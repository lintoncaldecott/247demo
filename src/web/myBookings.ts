import { readSaved, save } from "./storage";

// Cancel tokens stay in this browser: holding one is the only proof that a booking is yours.
// They are kept by booking id, not by hour, because after the daily reset someone else can
// have the hour that used to be yours.
const KEY = "prd.myBookings";

type Mine = { id: string; cancelToken: string };

function readAll(): Mine[] {
  try {
    return JSON.parse(readSaved(KEY) ?? "[]");
  } catch {
    return [];
  }
}

export function remember(items: Mine[]): void {
  save(KEY, JSON.stringify([...readAll(), ...items.map(({ id, cancelToken }) => ({ id, cancelToken }))]));
}

export function tokenFor(id: string): string | undefined {
  return readAll().find((item) => item.id === id)?.cancelToken;
}

export function forget(cancelToken: string): void {
  save(KEY, JSON.stringify(readAll().filter((item) => item.cancelToken !== cancelToken)));
}
