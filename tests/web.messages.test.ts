import { expect, test } from "vitest";
import { findRoom } from "../src/shared/rooms";
import { describeBooking } from "../src/web/messages";

const autumn = findRoom("autumn-week")!;
const response = (reason: "repeated-hour-first" | "repeated-hour-tapped") => ({
  booked: [{ id: "1", slotStart: "2027-10-26T00:00:00Z", cancelToken: "t" }],
  taken: [],
  notes: [{ date: "2027-10-31", reason }],
  replayed: false,
});

test("says which of the two 1am hours was booked", () => {
  expect(describeBooking(autumn, "2027-10-26T00:00:00Z", response("repeated-hour-first"), autumn.zone)).toBe(
    "1 hour booked. Sun 31 October has two 1am hours. You have the first.",
  );
  expect(describeBooking(autumn, "2027-10-31T01:00:00Z", response("repeated-hour-tapped"), autumn.zone)).toBe(
    "1 hour booked. Sun 31 October has two 1am hours. You have the one you chose.",
  );
});

test("does not claim the repeated hour when somebody else already had it", () => {
  const taken = { ...response("repeated-hour-first"), taken: ["2027-10-31T00:00:00Z"] };
  expect(describeBooking(autumn, "2027-10-26T00:00:00Z", taken, autumn.zone)).toBe(
    "1 hour booked; already taken: Sun 1am. Sun 31 October has two 1am hours. The first was already taken.",
  );
});

test("says whose clock it means when viewing from another zone", () => {
  expect(
    describeBooking(autumn, "2027-10-26T00:00:00Z", response("repeated-hour-first"), "America/Los_Angeles"),
  ).toContain("Times here are London time.");
});
