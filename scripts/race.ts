// Sends two bookings for the same free hour at the same moment and checks that exactly one wins.
import { slotsFor } from "../src/shared/time";
import type { BookResponse, RoomDetail } from "../src/shared/types";

const base = process.argv[2]?.replace(/\/$/, "");
if (!base) throw new Error("Usage: npm run race -- <base-url>");

const detail = (await (await fetch(`${base}/api/rooms/holy-week`)).json()) as RoomDetail;
const taken = new Set(detail.bookings.map((booking) => booking.slotStart));
const slotStart = slotsFor(detail.room).find((instant) => !taken.has(instant));
if (!slotStart) throw new Error("No free hour to race for");

const book = (firstName: string) =>
  fetch(`${base}/api/rooms/holy-week/bookings`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ slotStart, firstName, idempotencyKey: crypto.randomUUID() }),
  });
const responses = await Promise.all([book("Ann"), book("Ben")]);
const statuses = responses.map((response) => response.status);
console.log(`${slotStart}: ${statuses.join(" and ")}`);

for (const response of responses.filter((r) => r.status === 201)) {
  const { booked } = (await response.json()) as BookResponse;
  await fetch(`${base}/api/bookings/${booked[0].cancelToken}`, { method: "DELETE" });
}
if (statuses.sort().join() !== "201,409") process.exitCode = 1;
