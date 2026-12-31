import { neon } from "@neondatabase/serverless";
import type { RoomDetail } from "../shared/types";
import { seedBookings } from "./seed";

export type Query = (text: string, params?: unknown[]) => Promise<Record<string, unknown>[]>;
export type Booking = { id: string; roomId: string; slotStart: string; firstName: string; cancelToken: string };

export function neonQuery(databaseUrl: string): Query {
  const sql = neon(databaseUrl);
  return (text, params) => sql.query(text, params);
}

// Formatted in SQL so every driver returns the same text that slotsFor produces.
const SLOT_START = `to_char(slot_start at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "slotStart"`;
const BOOKING = `id::text as id, room_id as "roomId", ${SLOT_START}, first_name as "firstName", cancel_token as "cancelToken"`;

export async function listBookings(q: Query, roomId: string): Promise<RoomDetail["bookings"]> {
  const rows = await q(
    `select id::text as id, ${SLOT_START}, first_name as "firstName" from bookings where room_id = $1 order by slot_start`,
    [roomId],
  );
  return rows as RoomDetail["bookings"];
}

export async function countByRoom(q: Query): Promise<Record<string, number>> {
  const rows = await q(`select room_id, count(*)::int as n from bookings group by room_id`);
  return Object.fromEntries(rows.map((row) => [row.room_id, row.n]));
}

export async function countVisitorBookings(q: Query): Promise<number> {
  const [row] = await q(`select count(*)::int as n from bookings where not seeded`);
  return row.n as number;
}

// One statement, so there is no gap between checking that an hour is free and taking it.
// Hours that are already booked are skipped by the unique rule and simply not returned.
export async function insertBookings(
  q: Query,
  roomId: string,
  instants: string[],
  firstName: string,
  idempotencyKey: string,
): Promise<Booking[]> {
  const rows = await q(
    `insert into bookings (room_id, slot_start, first_name, idempotency_key, cancel_token)
     select $1, slot.start, $2, $3, slot.token
     from unnest($4::timestamptz[], $5::text[]) as slot(start, token)
     on conflict (room_id, slot_start) do nothing
     returning ${BOOKING}`,
    [roomId, firstName, idempotencyKey, instants, instants.map(() => crypto.randomUUID())],
  );
  return (rows as Booking[]).sort((a, b) => a.slotStart.localeCompare(b.slotStart));
}

export async function findByIdempotencyKey(q: Query, key: string): Promise<Booking[]> {
  const rows = await q(
    `select ${BOOKING} from bookings where idempotency_key = $1 and not seeded order by slot_start`,
    [key],
  );
  return rows as Booking[];
}

export async function cancelBooking(q: Query, cancelToken: string): Promise<boolean> {
  const rows = await q(`delete from bookings where cancel_token = $1 and not seeded returning id`, [cancelToken]);
  return rows.length > 0;
}

// Only visitor rows are deleted, so nobody ever loads an empty room during a reset.
export async function resetToSeed(q: Query): Promise<void> {
  await q(`delete from bookings where not seeded`);
  const seed = seedBookings();
  await q(
    `insert into bookings (room_id, slot_start, first_name, idempotency_key, cancel_token, seeded)
     select room_id, slot_start, first_name, 'seed', token, true
     from unnest($1::text[], $2::timestamptz[], $3::text[], $4::text[]) as s(room_id, slot_start, first_name, token)
     on conflict (room_id, slot_start) do nothing`,
    [
      seed.map((s) => s.roomId),
      seed.map((s) => s.slotStart),
      seed.map((s) => s.firstName),
      seed.map(() => crypto.randomUUID()),
    ],
  );
}
