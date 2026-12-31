import { expect, test, vi } from "vitest";
import { findRoom } from "../src/shared/rooms";
import { buildDays, safeZone, slotsFor, type SlotRow } from "../src/shared/time";

const holy = findRoom("holy-week")!;
const autumn = findRoom("autumn-week")!;
const seattle = findRoom("seattle-24")!;

test("spring night in the room's zone", () => {
  const day = buildDays(holy, "Europe/London").find((d) => d.date === "2027-03-28")!;
  expect(day.heading).toBe("Sun 28 March");
  expect(day.tag).toBe("23-hour day");
  expect(day.rows.slice(0, 4)).toEqual([
    { kind: "slot", instant: "2027-03-28T00:00:00Z", label: "12am" },
    { kind: "clock-change", text: "London clocks go forward here: the room has no 1am tonight" },
    { kind: "slot", instant: "2027-03-28T01:00:00Z", label: "2am" },
    { kind: "slot", instant: "2027-03-28T02:00:00Z", label: "3am" },
  ]);
});

test("autumn night has two distinct 1am rows", () => {
  const day = buildDays(autumn, "Europe/London").find((d) => d.date === "2027-10-31")!;
  expect(day.tag).toBe("25-hour day");
  const labels = day.rows.map((r) => (r.kind === "slot" ? r.label : "CHANGE"));
  expect(labels.slice(0, 5)).toEqual(["12am", "1am BST", "CHANGE", "1am GMT", "2am"]);
  expect(day.rows[2]).toEqual({
    kind: "clock-change",
    text: "London clocks go back here: the room has two 1am hours tonight",
  });
});

test("the second 1am reads GMT in browsers that call it GMT+0", () => {
  // Chrome's data names London's winter time "GMT+0"; Node's names it "GMT".
  const real = Intl.DateTimeFormat.prototype.formatToParts;
  const spy = vi.spyOn(Intl.DateTimeFormat.prototype, "formatToParts").mockImplementation(function (this: Intl.DateTimeFormat, date) {
    return real.call(this, date).map((part) => (part.value === "GMT" ? { ...part, value: "GMT+0" } : part));
  });
  const day = buildDays(autumn, "Europe/London").find((d) => d.date === "2027-10-31")!;
  spy.mockRestore();
  expect(day.rows.map((r) => r.kind === "slot" && r.label)).toContain("1am GMT");
});

test("viewing the spring night from Seattle", () => {
  const days = buildDays(holy, "America/Los_Angeles");
  const sat = days.find((d) => d.date === "2027-03-27")!;
  expect(sat.tag).toBeUndefined();
  const i = sat.rows.findIndex((r) => r.kind === "clock-change");
  expect(sat.rows[i - 1]).toEqual({
    kind: "slot",
    instant: "2027-03-28T00:00:00Z",
    label: "5pm",
    roomLabel: "Sun 12am London time",
  });
  expect(sat.rows[i + 1]).toEqual({
    kind: "slot",
    instant: "2027-03-28T01:00:00Z",
    label: "6pm",
    roomLabel: "Sun 2am London time",
  });
});

test("every slot appears exactly once in any viewing zone", () => {
  for (const z of ["Europe/London", "America/Los_Angeles", "Africa/Johannesburg"]) {
    const instants = buildDays(autumn, z)
      .flatMap((d) => d.rows)
      .filter((r) => r.kind === "slot")
      .map((r) => (r as SlotRow).instant);
    expect(instants).toEqual(slotsFor(autumn));
  }
});

test("plain day has no tag and no change row", () => {
  const days = buildDays(seattle, "America/Los_Angeles");
  expect(days.every((d) => d.tag === undefined && d.rows.every((r) => r.kind === "slot"))).toBe(true);
});

test("a zone on the half hour shows its minutes", () => {
  const [first] = buildDays(holy, "Asia/Kolkata")[0].rows;
  expect(first).toMatchObject({ instant: "2027-03-21T18:00:00Z", label: "11:30pm", roomLabel: "Sun 6pm London time" });
});

test("safeZone tidies the spelling, so the room's own zone is recognised", () => {
  expect(safeZone("europe/london", "America/Los_Angeles")).toBe("Europe/London");
});

test("safeZone falls back on an unknown zone", () => {
  expect(safeZone("Mars/Olympus", "Europe/London")).toBe("Europe/London");
  expect(safeZone(undefined, "Europe/London")).toBe("Europe/London");
  expect(safeZone("Africa/Johannesburg", "Europe/London")).toBe("Africa/Johannesburg");
});
