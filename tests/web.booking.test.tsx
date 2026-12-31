// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { findRoom, ROOMS } from "../src/shared/rooms";
import { slotsFor } from "../src/shared/time";
import type { BookRequest, BookResponse } from "../src/shared/types";
import { App } from "../src/web/App";

const EASTER_2AM = "2027-03-28T01:00:00Z";
const holy = findRoom("holy-week")!;

// A stand-in for the API that remembers bookings, so the page can be checked after it reloads.
let bookings: { id: string; slotStart: string; firstName: string }[];
let nextId: number;
let answerBooking: (request: BookRequest) => Promise<Response>;
let cancelStatus: number;
let sent: { method: string; path: string; body?: BookRequest }[];

const reply = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status });
const booked = (request: BookRequest, extra: Partial<BookResponse> = {}) => {
  const id = String(nextId++);
  bookings.push({ id, slotStart: request.slotStart, firstName: request.firstName });
  const mine = [{ id, slotStart: request.slotStart, cancelToken: `token-${request.firstName}` }];
  return reply(201, { booked: mine, taken: [], notes: [], replayed: false, ...extra });
};
const takenReply = () => reply(409, { error: "taken", message: "Someone just took that hour." });

const fakeFetch: typeof fetch = async (input, init) => {
  const path = String(input);
  const method = init?.method ?? "GET";
  const body = init?.body ? (JSON.parse(String(init.body)) as BookRequest) : undefined;
  sent.push({ method, path, body });
  if (method === "POST") return answerBooking(body!);
  if (method === "DELETE") {
    bookings = [];
    return reply(cancelStatus, cancelStatus === 204 ? undefined : { error: "not-found", message: "No such booking." });
  }
  return reply(200, { room: { ...holy, totalSlots: 155, filledSlots: bookings.length }, bookings });
};

// jsdom has no modal dialogs; open and closed is all these tests need.
HTMLDialogElement.prototype.showModal = function () {
  this.open = true;
};
HTMLDialogElement.prototype.close = function () {
  this.open = false;
};

beforeEach(() => {
  bookings = [];
  nextId = 1;
  sent = [];
  cancelStatus = 204;
  answerBooking = async (request) => booked(request);
  vi.stubGlobal("fetch", fakeFetch);
  localStorage.clear();
  history.replaceState(null, "", "/rooms/holy-week");
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const posts = () => sent.filter((s) => s.method === "POST");
const gets = () => sent.filter((s) => s.method === "GET" && s.path === "/api/rooms/holy-week");

async function openDialog(hour = "Book 2am, Sun 28 March") {
  render(<App />);
  fireEvent.click(await screen.findByRole("button", { name: hour }));
  return within(await screen.findByRole("dialog"));
}
async function submit(name: string, everyDay = false) {
  const dialog = await openDialog();
  fireEvent.change(dialog.getByLabelText("First name"), { target: { value: name } });
  if (everyDay) fireEvent.click(dialog.getByLabelText("This hour every day"));
  fireEvent.click(dialog.getByRole("button", { name: "Book" }));
  return dialog;
}

test("booking a free hour sends it once and shows it as mine", async () => {
  await submit("  Thandi ");
  expect(await screen.findByText("Thandi (you)")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Cancel 2am, Sun 28 March" })).toBeTruthy();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(posts()).toHaveLength(1);
  expect(posts()[0]).toMatchObject({
    path: "/api/rooms/holy-week/bookings",
    body: { slotStart: EASTER_2AM, firstName: "Thandi", everyDay: false },
  });
  expect(posts()[0].body!.idempotencyKey.length).toBeGreaterThanOrEqual(8);
});

test("an invalid name is explained and nothing is sent", async () => {
  const dialog = await submit("R2D2");
  expect(dialog.getByText("Please use letters only, up to 20.")).toBeTruthy();
  expect(posts()).toHaveLength(0);
});

test("pressing Book again after a lost connection repeats the same request", async () => {
  answerBooking = async () => {
    throw new TypeError("offline");
  };
  const dialog = await submit("Thandi");
  await dialog.findByRole("alert");
  answerBooking = async (request) => booked(request);
  fireEvent.click(dialog.getByRole("button", { name: "Book" }));
  expect(await screen.findByText("Thandi (you)")).toBeTruthy();
  expect(posts()).toHaveLength(2);
  expect(posts()[1].body).toEqual(posts()[0].body);
});

test("changing the form after a lost connection makes a new request, not a repeat of the old one", async () => {
  answerBooking = async () => {
    throw new TypeError("offline");
  };
  const dialog = await submit("Thandi");
  await dialog.findByRole("alert");
  fireEvent.click(dialog.getByLabelText("This hour every day"));
  answerBooking = async (request) => booked(request);
  fireEvent.click(dialog.getByRole("button", { name: "Book" }));
  await screen.findByText("Thandi (you)");
  expect(posts()[1].body!.idempotencyKey).not.toBe(posts()[0].body!.idempotencyKey);
});

test("after the daily reset, a stranger with my name in my old hour is not me", async () => {
  await submit("Ann");
  await screen.findByText("Ann (you)");
  cleanup();
  bookings = [{ id: "77", slotStart: EASTER_2AM, firstName: "Ann" }];
  render(<App />);
  expect(await screen.findByText("Ann")).toBeTruthy();
  expect(screen.queryByRole("button", { name: /^Cancel/ })).toBeNull();
});

test("keyboard focus moves to the message, then back to the row", async () => {
  await submit("Thandi");
  const message = await screen.findByText("Booked 2am, Sun 28 March.");
  await screen.findByText("Thandi (you)");
  expect(document.activeElement).toBe(message);
  fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Cancel 2am, Sun 28 March" }));
});

test("an hour someone else just took is explained and the list refreshed", async () => {
  answerBooking = async () => {
    bookings = [{ id: "99", slotStart: EASTER_2AM, firstName: "Ben" }];
    return takenReply();
  };
  await submit("Thandi");
  expect(await screen.findByText("Someone just took that hour.")).toBeTruthy();
  expect(await screen.findByText("Ben")).toBeTruthy();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(gets()).toHaveLength(2);
});

test("a rate limit shows the server's own message", async () => {
  answerBooking = async () => reply(429, { error: "busy", message: "Try again in a minute." });
  await submit("Thandi");
  expect(await screen.findByText("Try again in a minute.")).toBeTruthy();
});

test("every day: says what was booked, what was taken and what the clocks did", async () => {
  answerBooking = async (request) =>
    booked(request, {
      taken: ["2027-03-23T01:00:00Z"],
      notes: [{ date: "2027-03-28", reason: "no-such-hour" }],
    });
  const dialog = await openDialog("Book 1am, Mon 22 March");
  fireEvent.change(dialog.getByLabelText("First name"), { target: { value: "Thandi" } });
  fireEvent.click(dialog.getByLabelText("This hour every day"));
  fireEvent.click(dialog.getByRole("button", { name: "Book" }));
  const status = await screen.findByText(/already taken: Tue 1am/);
  expect(status.textContent).toContain("1 hour booked");
  expect(status.textContent).toContain("Sun 28 March has no 1am, because the clocks go forward.");
  expect(posts()[0].body!.everyDay).toBe(true);
});

test.each([204, 404])("cancelling removes my booking when the server answers %i", async (status) => {
  await submit("Thandi");
  await screen.findByText("Thandi (you)");
  cancelStatus = status;
  fireEvent.click(screen.getByRole("button", { name: "Cancel 2am, Sun 28 March" }));
  await waitFor(() => expect(screen.queryByText("Thandi (you)")).toBeNull());
  expect(sent).toContainEqual({ method: "DELETE", path: "/api/bookings/token-Thandi", body: undefined });
  expect(localStorage.getItem("prd.myBookings")).toBe("[]");
});

test("the race demo sends both bookings before either is answered, then can be undone", async () => {
  const waiting: (() => void)[] = [];
  answerBooking = (request) =>
    new Promise((resolve) => waiting.push(() => resolve(request.firstName === "Ann" ? booked(request) : takenReply())));
  render(<App />);
  fireEvent.click(await screen.findByRole("button", { name: "Send two bookings at once" }));
  expect(posts().map((p) => p.body!.firstName)).toEqual(["Ann", "Ben"]);
  expect(posts()[0].body!.slotStart).toBe(posts()[1].body!.slotStart);
  expect(posts()[0].body!.idempotencyKey).not.toBe(posts()[1].body!.idempotencyKey);

  waiting.forEach((answer) => answer());
  expect(await screen.findByText("201: booked")).toBeTruthy();
  expect(screen.getByText("409: someone just took that hour")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Undo" }));
  await waitFor(() => expect(sent.some((s) => s.method === "DELETE" && s.path.endsWith("token-Ann"))).toBe(true));
  expect(await screen.findByRole("button", { name: "Send two bookings at once" })).toBeTruthy();
});

test("the race demo is off when the room is full", async () => {
  bookings = slotsFor(ROOMS[0]).map((slotStart) => ({ id: slotStart, slotStart, firstName: "Grace" }));
  render(<App />);
  const button = await screen.findByRole<HTMLButtonElement>("button", { name: "Send two bookings at once" });
  expect(button.disabled).toBe(true);
  expect(screen.getByText("No free hours left to try this on.")).toBeTruthy();
});
