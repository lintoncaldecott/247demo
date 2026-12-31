import { beforeEach, expect, test } from "vitest";
import { ROOMS } from "../src/shared/rooms";
import { slotsFor } from "../src/shared/time";
import { seedBookings } from "../src/worker/seed";
import {
  cancelBooking,
  countByRoom,
  countVisitorBookings,
  findByIdempotencyKey,
  insertBookings,
  listBookings,
  resetToSeed,
  type Query,
} from "../src/worker/store";
import { testQuery } from "./helpers/pglite";

let q: Query;
beforeEach(async () => {
  q = await testQuery();
});

test("a slot can be booked once", async () => {
  const a = await insertBookings(q, "holy-week", ["2027-03-28T01:00:00Z"], "Ann", "k1");
  const b = await insertBookings(q, "holy-week", ["2027-03-28T01:00:00Z"], "Ben", "k2");
  expect(a).toHaveLength(1);
  expect(b).toHaveLength(0);
  expect(await listBookings(q, "holy-week")).toEqual([
    { id: a[0].id, slotStart: "2027-03-28T01:00:00Z", firstName: "Ann" },
  ]);
});

test("a batch books the free instants and reports only those", async () => {
  await insertBookings(q, "holy-week", ["2027-03-23T03:00:00Z"], "Ann", "k1");
  const r = await insertBookings(
    q,
    "holy-week",
    ["2027-03-22T03:00:00Z", "2027-03-23T03:00:00Z", "2027-03-24T03:00:00Z"],
    "Ben",
    "k2",
  );
  expect(r.map((b) => b.slotStart)).toEqual(["2027-03-22T03:00:00Z", "2027-03-24T03:00:00Z"]);
  expect(new Set(r.map((b) => b.cancelToken)).size).toBe(2);
});

test("the same instant in two rooms does not clash", async () => {
  expect(await insertBookings(q, "holy-week", ["2027-03-28T01:00:00Z"], "Ann", "k1")).toHaveLength(1);
  expect(await insertBookings(q, "autumn-week", ["2027-03-28T01:00:00Z"], "Ben", "k2")).toHaveLength(1);
  expect(await countByRoom(q)).toEqual({ "holy-week": 1, "autumn-week": 1 });
});

test("findByIdempotencyKey returns what that key created", async () => {
  await insertBookings(q, "holy-week", ["2027-03-21T18:00:00Z"], "Ann", "k1");
  const made = await insertBookings(q, "holy-week", ["2027-03-22T03:00:00Z", "2027-03-23T03:00:00Z"], "Ben", "k2");
  expect(made).toHaveLength(2);
  expect(await findByIdempotencyKey(q, "k2")).toEqual(made);
  expect(await findByIdempotencyKey(q, "k3")).toEqual([]);
});

test("cancel needs the right token and never removes seed rows", async () => {
  const [b] = await insertBookings(q, "holy-week", ["2027-03-28T01:00:00Z"], "Ann", "k1");
  expect(await cancelBooking(q, "wrong")).toBe(false);
  expect(await cancelBooking(q, b.cancelToken)).toBe(true);
  expect(await cancelBooking(q, b.cancelToken)).toBe(false);

  await resetToSeed(q);
  // Seed tokens are never exposed, so the test has to read one from the table.
  const [seedRow] = await q("select cancel_token from bookings where seeded limit 1");
  expect(await cancelBooking(q, seedRow.cancel_token as string)).toBe(false);
});

test("resetToSeed removes visitor bookings and restores the seed", async () => {
  await resetToSeed(q);
  const seeded = (await listBookings(q, "holy-week")).length;
  expect(seeded).toBeGreaterThan(0);
  await insertBookings(q, "holy-week", ["2027-03-28T01:00:00Z"], "Ann", "k1");
  expect(await countVisitorBookings(q)).toBe(1);
  await resetToSeed(q);
  expect(await countVisitorBookings(q)).toBe(0);
  expect((await listBookings(q, "holy-week")).length).toBe(seeded);
});

test("seed leaves the clock-change slots free and fills at least 85%", () => {
  const seed = seedBookings();
  for (const room of ROOMS) {
    const n = seed.filter((s) => s.roomId === room.id).length;
    expect(n / slotsFor(room).length).toBeGreaterThanOrEqual(0.85);
    expect(n).toBeLessThan(slotsFor(room).length);
  }
  const taken = new Set(seed.map((s) => `${s.roomId}|${s.slotStart}`));
  for (const k of [
    "holy-week|2027-03-28T00:00:00Z",
    "holy-week|2027-03-28T01:00:00Z",
    "autumn-week|2027-10-31T00:00:00Z",
    "autumn-week|2027-10-31T01:00:00Z",
  ])
    expect(taken.has(k)).toBe(false);
  expect(seedBookings()).toEqual(seed); // deterministic
});
