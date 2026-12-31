import { Hono } from "hono";
import { cleanFirstName } from "../shared/names";
import { findRoom, ROOMS, type Room } from "../shared/rooms";
import { dailyRepeat, isSlot, slotsFor } from "../shared/time";
import type { ApiError, BookRequest, BookResponse, RoomDetail, RoomSummary } from "../shared/types";
import {
  cancelBooking,
  countByRoom,
  countVisitorBookings,
  findByIdempotencyKey,
  insertBookings,
  listBookings,
  resetToSeed,
  type Booking,
  type Query,
} from "./store";

export type Deps = { query: Query; resetSecret: string; allow: (key: string) => Promise<boolean> };

const MAX_VISITOR_BOOKINGS = 300;

const failure = (error: ApiError["error"], message: string): ApiError => ({ error, message });

const summarise = (room: Room, filledSlots: number): RoomSummary => ({
  ...room,
  totalSlots: slotsFor(room).length,
  filledSlots,
});

export function createApp({ query, resetSecret, allow }: Deps): Hono {
  const app = new Hono();

  app.notFound((c) => c.json(failure("not-found", "There is nothing here."), 404));
  app.onError((error, c) => {
    console.error(error);
    return c.json(failure("busy", "The prayer room is not answering. Try again in a moment."), 503);
  });

  app.get("/api/rooms", async (c) => {
    const filled = await countByRoom(query);
    return c.json(ROOMS.map((room) => summarise(room, filled[room.id] ?? 0)));
  });

  app.get("/api/rooms/:id", async (c) => {
    const room = findRoom(c.req.param("id"));
    if (!room) return c.json(failure("not-found", "No such room."), 404);
    const bookings = await listBookings(query, room.id);
    const detail: RoomDetail = { room: summarise(room, bookings.length), bookings };
    return c.json(detail);
  });

  app.post("/api/rooms/:id/bookings", async (c) => {
    const room = findRoom(c.req.param("id"));
    if (!room) return c.json(failure("not-found", "No such room."), 404);
    const request = parseBookRequest(room, await c.req.json().catch(() => null));
    if (!request) return c.json(failure("invalid", "That booking request is not valid."), 400);

    const { slotStart, firstName, idempotencyKey, everyDay } = request;
    const { instants, notes } = everyDay ? dailyRepeat(room, slotStart) : { instants: [slotStart], notes: [] };
    const respond = (made: Booking[], replayed: boolean): BookResponse => ({
      booked: made.map(({ id, slotStart, cancelToken }) => ({ id, slotStart, cancelToken })),
      taken: instants.filter((instant) => !made.some((booking) => booking.slotStart === instant)),
      notes,
      replayed,
    });

    // Checked before the limits, so a retry after a lost response always gets its answer.
    const earlier = await findByIdempotencyKey(query, idempotencyKey);
    if (earlier.length > 0) return c.json(respond(earlier, true), 200);

    if (!(await allow(c.req.header("CF-Connecting-IP") ?? "local"))) {
      return c.json(failure("busy", "Too many bookings from this connection. Try again in a minute."), 429);
    }
    if ((await countVisitorBookings(query)) >= MAX_VISITOR_BOOKINGS) {
      return c.json(failure("busy", "The demo is full for today. It resets every day."), 429);
    }

    const made = await insertBookings(query, room.id, instants, firstName, idempotencyKey);
    if (made.length > 0) return c.json(respond(made, false), 201);

    // Nothing was free. Either someone else has the hour, or this same request arrived
    // twice at once and the other copy won.
    const twin = await findByIdempotencyKey(query, idempotencyKey);
    if (twin.length > 0) return c.json(respond(twin, true), 200);
    return c.json(failure("taken", "Someone just took that hour."), 409);
  });

  app.delete("/api/bookings/:cancelToken", async (c) => {
    if (await cancelBooking(query, c.req.param("cancelToken"))) return c.body(null, 204);
    return c.json(failure("not-found", "No such booking."), 404);
  });

  app.post("/api/admin/reset", async (c) => {
    const authorised = await sameText(c.req.header("Authorization") ?? "", `Bearer ${resetSecret}`);
    if (!resetSecret || !authorised) return c.json(failure("unauthorised", "Wrong or missing secret."), 401);
    await resetToSeed(query);
    return c.body(null, 204);
  });

  return app;
}

function parseBookRequest(room: Room, body: unknown): BookRequest | null {
  if (typeof body !== "object" || body === null) return null;
  const { slotStart, firstName, idempotencyKey, everyDay } = body as Record<string, unknown>;
  const name = cleanFirstName(firstName);
  if (typeof slotStart !== "string" || !isSlot(room, slotStart) || !name) return null;
  if (typeof idempotencyKey !== "string" || idempotencyKey.length < 8 || idempotencyKey.length > 64) return null;
  return { slotStart, firstName: name, idempotencyKey, everyDay: everyDay === true };
}

// Hashing first gives equal lengths, and every byte is compared, so the time taken says
// nothing about how much of a guess was right.
async function sameText(a: string, b: string): Promise<boolean> {
  const digest = async (text: string) =>
    new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  const [x, y] = [await digest(a), await digest(b)];
  return x.reduce((difference, byte, i) => difference | (byte ^ y[i]), 0) === 0;
}
