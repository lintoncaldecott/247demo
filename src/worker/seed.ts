import { ROOMS } from "../shared/rooms";
import { hourInZone, slotsFor } from "../shared/time";

const NAMES = [
  "Thandi", "Pieter", "Grace", "Zoë", "José", "Amara", "Callum", "Mei", "Ravi", "Ingrid",
  "Tomasz", "Aisha", "Siobhán", "Kofi", "Hana", "Mateus", "Nomsa", "Elspeth", "Yusuf", "Anneke",
];

// Kept free so a visitor can always try the hours either side of each clock change.
const ALWAYS_FREE = new Set([
  "holy-week|2027-03-28T00:00:00Z",
  "holy-week|2027-03-28T01:00:00Z",
  "autumn-week|2027-10-31T00:00:00Z",
  "autumn-week|2027-10-31T01:00:00Z",
]);

// Fixed arithmetic instead of randomness, so every reset gives the same rooms.
export function seedBookings(): { roomId: string; slotStart: string; firstName: string }[] {
  return ROOMS.flatMap((room, r) =>
    slotsFor(room).flatMap((slotStart, i) => {
      const hour = hourInZone(slotStart, room.zone);
      const quietNightHour = hour >= 1 && hour < 4 && i % 4 !== 0;
      const daytimeGap = i % 37 === 20;
      if (quietNightHour || daytimeGap || ALWAYS_FREE.has(`${room.id}|${slotStart}`)) return [];
      return [{ roomId: room.id, slotStart, firstName: NAMES[(i * 7 + r) % NAMES.length] }];
    }),
  );
}
