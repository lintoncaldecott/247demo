import { expect, test } from "vitest";
import { findRoom } from "../src/shared/rooms";
import { dailyRepeat } from "../src/shared/time";

const holy = findRoom("holy-week")!;
const autumn = findRoom("autumn-week")!;

test("3am every day of Holy Week", () => {
  const r = dailyRepeat(holy, "2027-03-22T03:00:00Z"); // Mon 3am GMT
  expect(r.instants).toHaveLength(7); // 22nd to 28th
  expect(r.instants.at(-1)).toBe("2027-03-28T02:00:00Z"); // 3am BST
  expect(r.notes).toEqual([]);
});

test("1am every day of Holy Week skips the missing hour", () => {
  const r = dailyRepeat(holy, "2027-03-22T01:00:00Z");
  expect(r.instants).toHaveLength(6);
  expect(r.notes).toEqual([{ date: "2027-03-28", reason: "no-such-hour" }]);
});

test("1am every day of the autumn week takes the first 1am", () => {
  const r = dailyRepeat(autumn, "2027-10-26T00:00:00Z"); // Tue 1am BST
  expect(r.instants).toHaveLength(7);
  expect(r.instants).toContain("2027-10-31T00:00:00Z");
  expect(r.instants).not.toContain("2027-10-31T01:00:00Z");
  expect(r.notes).toEqual([{ date: "2027-10-31", reason: "repeated-hour-first" }]);
});

test("starting from the second 1am books the second 1am", () => {
  const r = dailyRepeat(autumn, "2027-10-31T01:00:00Z");
  expect(r.instants).toContain("2027-10-31T01:00:00Z");
  expect(r.instants).not.toContain("2027-10-31T00:00:00Z");
  expect(r.notes).toEqual([{ date: "2027-10-31", reason: "repeated-hour-tapped" }]);
});

test("an hour outside the first and last partial days is omitted silently", () => {
  const r = dailyRepeat(holy, "2027-03-22T12:00:00Z"); // noon: not on the 21st (starts 6pm) or 28th (ends 6am)
  expect(r.instants).toHaveLength(6);
  expect(r.notes).toEqual([]);
});

test("throws on an instant that is not a slot", () => {
  expect(() => dailyRepeat(holy, "2027-03-22T12:30:00Z")).toThrow("not a slot");
});
