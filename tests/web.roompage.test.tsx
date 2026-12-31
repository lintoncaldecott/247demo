// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { findRoom } from "../src/shared/rooms";
import type { RoomDetail } from "../src/shared/types";
import { App } from "../src/web/App";

const detail: RoomDetail = {
  room: { ...findRoom("holy-week")!, totalSlots: 155, filledSlots: 1 },
  bookings: [{ id: "1", slotStart: "2027-03-28T02:00:00Z", firstName: "Grace" }],
};
const fetchStub = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchStub.mockImplementation(async () => new Response(JSON.stringify(detail)));
  vi.stubGlobal("fetch", fetchStub);
  localStorage.clear();
  history.replaceState(null, "", "/rooms/holy-week");
});
afterEach(() => {
  cleanup();
  fetchStub.mockReset();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const zoneSelect = () => screen.findByLabelText<HTMLSelectElement>("Viewing in");

test("shows the room, how full it is, and the disclaimer", async () => {
  render(<App />);
  expect(await screen.findByRole("heading", { name: "Holy Week prayer room" })).toBeTruthy();
  expect(screen.getByText("1 of 155 hours filled")).toBeTruthy();
  expect(screen.getByText("Personal demo by Linton Caldecott. Not affiliated with 24-7 Prayer.")).toBeTruthy();
});

test("the spring night has no 1am row and says why", async () => {
  render(<App />);
  const night = within(await screen.findByRole("region", { name: /Sun 28 March/ }));
  expect(night.getByText("23-hour day")).toBeTruthy();
  expect(night.getByText("London clocks go forward here: the room has no 1am tonight")).toBeTruthy();
  const threeAm = night.getByText("3am").closest("li")!;
  expect(within(threeAm).getByText("Grace")).toBeTruthy();
  expect(night.queryByText("1am")).toBeNull();
});

test("choosing another zone relabels the hours and keeps the room's time in view", async () => {
  render(<App />);
  fireEvent.change(await zoneSelect(), { target: { value: "America/Los_Angeles" } });
  expect(screen.getByText("Sun 12am London time")).toBeTruthy();
  expect(screen.queryByText("23-hour day")).toBeNull();
  expect(new URLSearchParams(location.search).get("tz")).toBe("America/Los_Angeles");
});

test("an unknown zone in the address falls back to the room's zone", async () => {
  history.replaceState(null, "", "/rooms/holy-week?tz=Mars/Olympus");
  render(<App />);
  expect((await zoneSelect()).value).toBe("Europe/London");
});

test("a room that cannot be reached offers another try, which works", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true, advanceTimeDelta: 100 });
  fetchStub.mockRejectedValueOnce(new TypeError("offline")).mockRejectedValueOnce(new TypeError("offline"));
  render(<App />);
  expect(screen.getByText("Opening the prayer room…")).toBeTruthy();
  await vi.advanceTimersByTimeAsync(2000);
  expect(await screen.findByText("Could not reach the prayer room.")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(await screen.findByRole("heading", { name: "Holy Week prayer room" })).toBeTruthy();
});

test("the room still opens when the browser blocks storage", async () => {
  vi.stubGlobal("localStorage", {
    getItem: () => {
      throw new DOMException("blocked", "SecurityError");
    },
    setItem: () => {
      throw new DOMException("blocked", "SecurityError");
    },
    clear: () => {},
  });
  render(<App />);
  expect(await screen.findByRole("heading", { name: "Holy Week prayer room" })).toBeTruthy();
});

test("an unknown address says so, with a way home", () => {
  history.replaceState(null, "", "/nowhere");
  render(<App />);
  expect(screen.getByText("Page not found")).toBeTruthy();
  expect(screen.getByRole("link", { name: /all rooms/i }).getAttribute("href")).toBe("/");
});
