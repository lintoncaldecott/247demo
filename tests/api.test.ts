import type { Hono } from "hono";
import { beforeEach, expect, test } from "vitest";
import { findRoom } from "../src/shared/rooms";
import { slotsFor } from "../src/shared/time";
import type { ApiError, BookRequest, BookResponse, RoomDetail, RoomSummary } from "../src/shared/types";
import { createApp } from "../src/worker/app";
import { countVisitorBookings, insertBookings, resetToSeed, type Query } from "../src/worker/store";
import { testQuery } from "./helpers/pglite";

let query: Query;
let app: Hono;
beforeEach(async () => {
  query = await testQuery();
  app = createApp({ query, resetSecret: "s3cret", allow: async () => true });
});

const EASTER_2AM = "2027-03-28T01:00:00Z";
const ann: BookRequest = { slotStart: EASTER_2AM, firstName: "Ann", idempotencyKey: "aaaaaaaa" };
const ben: BookRequest = { slotStart: EASTER_2AM, firstName: "Ben", idempotencyKey: "bbbbbbbb" };

const book = (to: Hono, body: unknown, room = "holy-week") =>
  to.request(`/api/rooms/${room}/bookings`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
const read = async <T>(response: Response | Promise<Response>) => (await (await response).json()) as T;
const bookingsIn = async (room = "holy-week") => (await read<RoomDetail>(app.request(`/api/rooms/${room}`))).bookings;

test("lists three rooms with counts", async () => {
  await book(app, ann);
  const rooms = await read<RoomSummary[]>(app.request("/api/rooms"));
  expect(rooms.map((r) => [r.id, r.totalSlots, r.filledSlots])).toEqual([
    ["holy-week", 155, 1],
    ["autumn-week", 169, 0],
    ["seattle-24", 24, 0],
  ]);
});

test("room detail 404 for an unknown room", async () => {
  const response = await app.request("/api/rooms/nowhere");
  expect(response.status).toBe(404);
  expect((await read<ApiError>(response)).error).toBe("not-found");
  expect((await book(app, ann, "nowhere")).status).toBe(404);
});

test("books a free hour", async () => {
  const response = await book(app, ann);
  expect(response.status).toBe(201);
  const body = await read<BookResponse>(response);
  expect(body).toEqual({
    booked: [{ id: expect.any(String), slotStart: EASTER_2AM, cancelToken: expect.any(String) }],
    taken: [],
    notes: [],
    replayed: false,
  });
  expect(await bookingsIn()).toEqual([{ id: body.booked[0].id, slotStart: EASTER_2AM, firstName: "Ann" }]);
});

test("two simultaneous requests for one hour: one 201, one 409", async () => {
  const [a, b] = await Promise.all([book(app, ann), book(app, ben)]);
  expect([a.status, b.status].sort()).toEqual([201, 409]);
  const refused = await read<ApiError>(a.status === 409 ? a : b);
  expect(refused).toEqual({ error: "taken", message: "Someone just took that hour." });
  expect(await bookingsIn()).toHaveLength(1);
});

test("the same request twice creates one booking", async () => {
  const first = await book(app, ann);
  const second = await book(app, ann);
  expect([first.status, second.status]).toEqual([201, 200]);
  const [original, repeat] = [await read<BookResponse>(first), await read<BookResponse>(second)];
  expect(repeat.replayed).toBe(true);
  expect(repeat.booked).toEqual(original.booked);
  expect(await bookingsIn()).toHaveLength(1);
});

test("the same request twice at the same moment creates one booking and no 409", async () => {
  const both = await Promise.all([book(app, ann), book(app, ann)]);
  expect(both.map((r) => r.status).sort()).toEqual([200, 201]);
  expect(await bookingsIn()).toHaveLength(1);
});

test("every day: books the free days, lists the taken ones, carries the notes", async () => {
  await book(app, { ...ann, slotStart: "2027-03-23T01:00:00Z" });
  const request = { ...ben, slotStart: "2027-03-22T01:00:00Z", everyDay: true };
  const r = await read<BookResponse>(book(app, request));
  expect(r.booked).toHaveLength(5);
  expect(r.taken).toEqual(["2027-03-23T01:00:00Z"]);
  expect(r.notes).toEqual([{ date: "2027-03-28", reason: "no-such-hour" }]);
  // A retry after a lost response tells the visitor the same thing.
  expect(await read<BookResponse>(book(app, request))).toEqual({ ...r, replayed: true });
});

test.each([
  { ...ann, slotStart: "2027-03-28T01:30:00Z" },
  { ...ann, slotStart: "2027-03-28T05:00:00Z" },
  { ...ann, slotStart: "nonsense" },
  { ...ann, slotStart: 42 },
  { ...ann, firstName: "<b>" },
  { ...ann, idempotencyKey: "short" },
  { ...ann, idempotencyKey: "x".repeat(65) },
  null,
  "{not json",
])("400 and nothing created for %o", async (body) => {
  const response = await book(app, body);
  expect(response.status).toBe(400);
  expect((await read<ApiError>(response)).error).toBe("invalid");
  expect(await countVisitorBookings(query)).toBe(0);
});

test("429 when the limiter refuses, but a repeat of a finished request still gets its answer", async () => {
  await book(app, ann);
  const limited = createApp({ query, resetSecret: "s3cret", allow: async () => false });
  const response = await book(limited, ben);
  expect(response.status).toBe(429);
  expect(await read<ApiError>(response)).toEqual({
    error: "busy",
    message: "Too many bookings from this connection. Try again in a minute.",
  });
  expect((await book(limited, ann)).status).toBe(200);
});

test("429 when 300 visitor bookings exist", async () => {
  const fill = [...slotsFor(findRoom("autumn-week")!), ...slotsFor(findRoom("holy-week")!)].slice(0, 300);
  await insertBookings(query, "autumn-week", fill, "Ann", "filler-key");
  const response = await book(app, ben);
  expect(response.status).toBe(429);
  expect((await read<ApiError>(response)).message).toBe("The demo is full for today. It resets every day.");
  expect(await bookingsIn()).toEqual([]);
});

test("cancel: 204 with the token, then 404; the hour is free again", async () => {
  const { booked } = await read<BookResponse>(book(app, ann));
  const cancel = () => app.request(`/api/bookings/${booked[0].cancelToken}`, { method: "DELETE" });
  expect((await cancel()).status).toBe(204);
  expect((await cancel()).status).toBe(404);
  expect((await book(app, ben)).status).toBe(201);
});

test("reset: 401 without the secret, 204 with it, visitor bookings gone", async () => {
  await resetToSeed(query);
  await book(app, ann);
  const reset = (to: Hono, headers: Record<string, string>) =>
    to.request("/api/admin/reset", { method: "POST", headers });
  expect((await reset(app, {})).status).toBe(401);
  expect((await reset(app, { authorization: "Bearer wrong" })).status).toBe(401);
  expect(await countVisitorBookings(query)).toBe(1);
  expect((await reset(app, { authorization: "Bearer s3cret" })).status).toBe(204);
  expect(await countVisitorBookings(query)).toBe(0);

  // A deployment with no secret set must refuse everyone, not accept an empty one.
  const unset = createApp({ query, resetSecret: "", allow: async () => true });
  expect((await reset(unset, { authorization: "Bearer " })).status).toBe(401);
});

test("a database failure is a 503 the page can retry", async () => {
  const broken = createApp({
    query: async () => {
      throw new Error("connection refused");
    },
    resetSecret: "s3cret",
    allow: async () => true,
  });
  expect((await broken.request("/api/rooms")).status).toBe(503);
});
