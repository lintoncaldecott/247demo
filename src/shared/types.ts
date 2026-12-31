import type { Room } from "./rooms";
import type { RepeatNote } from "./time";

export type RoomSummary = Room & { totalSlots: number; filledSlots: number };
export type RoomDetail = { room: RoomSummary; bookings: { id: string; slotStart: string; firstName: string }[] };
export type BookRequest = { slotStart: string; firstName: string; idempotencyKey: string; everyDay?: boolean };
export type BookResponse = {
  booked: { id: string; slotStart: string; cancelToken: string }[];
  taken: string[]; // instants requested but already booked by someone else
  notes: RepeatNote[];
  replayed: boolean; // true when this idempotency key had already been used
};
export type ApiError = { error: "not-found" | "invalid" | "taken" | "busy" | "unauthorised"; message: string };
