import type { Room } from "../shared/rooms";
import {
  cityOf,
  dateInZone,
  formatDate,
  formatHour,
  formatWeekdayHour,
  hourInZone,
  type RepeatNote,
} from "../shared/time";
import type { BookResponse } from "../shared/types";

// Says in plain words what "this hour every day" did. Times are on the room's clock,
// because that is the clock the repeat follows.
export function describeBooking(room: Room, tapped: string, response: BookResponse, viewingZone: string): string {
  const { booked, taken, notes } = response;
  const hour = formatHour(hourInZone(tapped, room.zone));

  const count = `${booked.length} ${booked.length === 1 ? "hour" : "hours"} booked`;
  const missed = taken.map((instant) => formatWeekdayHour(instant, room.zone)).join(", ");
  const sentences = [missed ? `${count}; already taken: ${missed}.` : `${count}.`];

  for (const note of notes) {
    const wasTaken = taken.some((instant) => dateInZone(instant, room.zone) === note.date);
    sentences.push(describeNote(note, hour, wasTaken));
  }
  if (viewingZone !== room.zone) sentences.push(`Times here are ${cityOf(room.zone)} time.`);
  return sentences.join(" ");
}

function describeNote({ date, reason }: RepeatNote, hour: string, wasTaken: boolean): string {
  const day = formatDate(date);
  if (reason === "no-such-hour") return `${day} has no ${hour}, because the clocks go forward.`;
  const which = reason === "repeated-hour-first" ? "first" : "one you chose";
  return `${day} has two ${hour} hours. ${wasTaken ? `The ${which} was already taken.` : `You have the ${which}.`}`;
}
