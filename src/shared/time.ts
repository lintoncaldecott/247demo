import type { Room } from "./rooms";

const HOUR_MS = 3_600_000;

function formatInstant(ms: number): string {
  return new Date(ms).toISOString().replace(".000Z", "Z");
}

// A room is a chain of real elapsed hours. Counting in UTC means a clock change
// can never open a gap in the chain or put two people in the same hour.
export function slotsFor(room: Room): string[] {
  const slots: string[] = [];
  for (let t = Date.parse(room.start); t < Date.parse(room.end); t += HOUR_MS) slots.push(formatInstant(t));
  return slots;
}

export function isSlot(room: Room, instant: string): boolean {
  return slotsFor(room).includes(instant);
}
