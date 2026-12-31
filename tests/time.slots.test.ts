import { Temporal } from "temporal-polyfill";
import { expect, test } from "vitest";
import { findRoom } from "../src/shared/rooms";
import { isSlot, slotsFor } from "../src/shared/time";

const holy = findRoom("holy-week")!;
const autumn = findRoom("autumn-week")!;
const seattle = findRoom("seattle-24")!;

test("room dates match the spec in local time", () => {
  // Guards the hand-converted UTC values and the time zone database's clock-change dates.
  const local = (i: string, z: string) =>
    Temporal.Instant.from(i).toZonedDateTimeISO(z).toPlainDateTime().toString();
  expect(local(holy.start, holy.zone)).toBe("2027-03-21T18:00:00");
  expect(local(holy.end, holy.zone)).toBe("2027-03-28T06:00:00");
  expect(local(autumn.start, autumn.zone)).toBe("2027-10-25T18:00:00");
  expect(local(autumn.end, autumn.zone)).toBe("2027-11-01T18:00:00");
  expect(local(seattle.start, seattle.zone)).toBe("2027-01-08T19:00:00");
  expect(local(seattle.end, seattle.zone)).toBe("2027-01-09T19:00:00");
});

test("slot counts", () => {
  expect(slotsFor(holy)).toHaveLength(155); // 156 clock hours less the missing one
  expect(slotsFor(autumn)).toHaveLength(169); // 168 clock hours plus the repeated one
  expect(slotsFor(seattle)).toHaveLength(24);
});

test("slots are consecutive real hours with no gap", () => {
  const s = slotsFor(holy);
  expect(s[0]).toBe("2027-03-21T18:00:00Z");
  expect(s.at(-1)).toBe("2027-03-28T04:00:00Z");
  for (let i = 1; i < s.length; i++) expect(Date.parse(s[i]) - Date.parse(s[i - 1])).toBe(3_600_000);
});

test("isSlot", () => {
  expect(isSlot(holy, "2027-03-28T01:00:00Z")).toBe(true);
  expect(isSlot(holy, "2027-03-28T01:30:00Z")).toBe(false);
  expect(isSlot(holy, "2027-03-28T05:00:00Z")).toBe(false); // the end is not a slot
  expect(isSlot(holy, "not a date")).toBe(false);
});
