// Cancel tokens stay in this browser: holding one is the only proof that a booking is yours.
const KEY = "prd.myBookings";

type Mine = { roomId: string; slotStart: string; cancelToken: string };

function readAll(): Mine[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]");
  } catch {
    return [];
  }
}

function writeAll(items: Mine[]): void {
  localStorage.setItem(KEY, JSON.stringify(items));
}

export function remember(roomId: string, items: { slotStart: string; cancelToken: string }[]): void {
  const isReplaced = (old: Mine) => old.roomId === roomId && items.some((item) => item.slotStart === old.slotStart);
  const added = items.map(({ slotStart, cancelToken }) => ({ roomId, slotStart, cancelToken }));
  writeAll([...readAll().filter((old) => !isReplaced(old)), ...added]);
}

export function tokenFor(roomId: string, slotStart: string): string | undefined {
  return readAll().find((item) => item.roomId === roomId && item.slotStart === slotStart)?.cancelToken;
}

export function forget(cancelToken: string): void {
  writeAll(readAll().filter((item) => item.cancelToken !== cancelToken));
}
