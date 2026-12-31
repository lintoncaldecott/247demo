import { Temporal } from "temporal-polyfill";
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

export type SlotRow = { kind: "slot"; instant: string; label: string; roomLabel?: string };
export type ClockChangeRow = { kind: "clock-change"; text: string };
export type DayGroup = {
  date: string;
  heading: string;
  tag?: "23-hour day" | "25-hour day";
  rows: (SlotRow | ClockChangeRow)[];
};

export function safeZone(zone: string | undefined, fallback: string): string {
  if (!zone) return fallback;
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: zone });
    return zone;
  } catch {
    return fallback;
  }
}

function inZone(instant: string, zone: string): Temporal.ZonedDateTime {
  return Temporal.Instant.from(instant).toZonedDateTimeISO(zone);
}

// "America/Los_Angeles" -> "Los Angeles"
export function cityOf(zone: string): string {
  return zone.split("/").at(-1)!.replaceAll("_", " ");
}

function formatHour(hour: number): string {
  return `${hour % 12 || 12}${hour < 12 ? "am" : "pm"}`;
}

function weekdayOf(date: Temporal.PlainDate): string {
  return date.toLocaleString("en-GB", { weekday: "short" });
}

// "2027-03-28" -> "Sun 28 March"
export function formatDate(date: string): string {
  const d = Temporal.PlainDate.from(date);
  return `${weekdayOf(d)} ${d.day} ${d.toLocaleString("en-GB", { month: "long" })}`;
}

// "Tue 1am"
export function formatWeekdayHour(instant: string, zone: string): string {
  const local = inZone(instant, zone);
  return `${weekdayOf(local.toPlainDate())} ${formatHour(local.hour)}`;
}

function zoneShortName(instant: string, zone: string): string {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: zone, timeZoneName: "short" }).formatToParts(
    new Date(instant),
  );
  return parts.find((part) => part.type === "timeZoneName")!.value;
}

function clockChangeText(room: Room, before: Temporal.ZonedDateTime, after: Temporal.ZonedDateTime): string {
  const city = cityOf(room.zone);
  if (after.offsetNanoseconds > before.offsetNanoseconds) {
    // The hour the old offset would have shown next is the one that does not exist.
    const missing = formatHour((before.hour + 1) % 24);
    return `${city} clocks go forward here: the room has no ${missing} tonight`;
  }
  return `${city} clocks go back here: the room has two ${formatHour(after.hour)} hours tonight`;
}

// Day headings and hour labels follow the viewer. Clock-change rows belong to the room:
// they sit at the instant the room's clocks change, wherever the viewer is.
export function buildDays(room: Room, viewingZone: string): DayGroup[] {
  const days: DayGroup[] = [];
  let previous: Temporal.ZonedDateTime | undefined;

  for (const instant of slotsFor(room)) {
    const viewed = inZone(instant, viewingZone);
    const inRoom = inZone(instant, room.zone);
    const date = viewed.toPlainDate().toString();

    let day = days.at(-1);
    if (day?.date !== date) {
      day = { date, heading: formatDate(date), rows: [] };
      const { hoursInDay } = viewed;
      if (viewingZone === room.zone && (hoursInDay === 23 || hoursInDay === 25)) day.tag = `${hoursInDay}-hour day`;
      days.push(day);
    }

    if (previous && previous.offsetNanoseconds !== inRoom.offsetNanoseconds) {
      day.rows.push({ kind: "clock-change", text: clockChangeText(room, previous, inRoom) });
    }
    previous = inRoom;

    const row: SlotRow = { kind: "slot", instant, label: formatHour(viewed.hour) };
    if (viewingZone !== room.zone) {
      row.roomLabel = `${formatWeekdayHour(instant, room.zone)} ${cityOf(room.zone)} time`;
    }
    day.rows.push(row);
  }

  for (const day of days) nameRepeatedHours(day, viewingZone);
  return days;
}

// Two rows in one day with the same label are told apart by the zone's short name: 1am BST, 1am GMT.
function nameRepeatedHours(day: DayGroup, zone: string): void {
  const slots = day.rows.filter((row) => row.kind === "slot");
  const labels = slots.map((slot) => slot.label);
  for (const slot of slots) {
    if (labels.filter((label) => label === slot.label).length > 1) {
      slot.label += ` ${zoneShortName(slot.instant, zone)}`;
    }
  }
}

export type RepeatNote = { date: string; reason: "no-such-hour" | "repeated-hour-first" | "repeated-hour-tapped" };

// "The same hour every day" means the same hour on the room's own clock, not every 24 hours.
export function dailyRepeat(room: Room, tappedInstant: string): { instants: string[]; notes: RepeatNote[] } {
  if (!isSlot(room, tappedInstant)) throw new RangeError(`${tappedInstant} is not a slot in ${room.id}`);

  const { hour } = inZone(tappedInstant, room.zone);
  const slotsByDate = new Map<string, string[]>();
  for (const instant of slotsFor(room)) {
    const local = inZone(instant, room.zone);
    const date = local.toPlainDate().toString();
    const matches = slotsByDate.get(date) ?? [];
    if (local.hour === hour) matches.push(instant);
    slotsByDate.set(date, matches);
  }

  const instants: string[] = [];
  const notes: RepeatNote[] = [];
  for (const [date, matches] of slotsByDate) {
    if (matches.length === 0) {
      if (hourIsSkipped(room, date, hour)) notes.push({ date, reason: "no-such-hour" });
    } else if (matches.length === 1) {
      instants.push(matches[0]);
    } else if (matches.includes(tappedInstant)) {
      instants.push(tappedInstant);
      notes.push({ date, reason: "repeated-hour-tapped" });
    } else {
      instants.push(matches[0]);
      notes.push({ date, reason: "repeated-hour-first" });
    }
  }
  return { instants, notes };
}

// True when the clocks jump over this hour while the room is running. Temporal resolves a
// local time that does not exist to a later one, so a different hour comes back.
function hourIsSkipped(room: Room, date: string, hour: number): boolean {
  const resolved = Temporal.PlainDate.from(date).toZonedDateTime({
    timeZone: room.zone,
    plainTime: new Temporal.PlainTime(hour),
  });
  return resolved.hour !== hour && isSlot(room, formatInstant(resolved.epochMilliseconds));
}

export function hourInZone(instant: string, zone: string): number {
  return inZone(instant, zone).hour;
}
