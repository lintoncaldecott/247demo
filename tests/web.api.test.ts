import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ApiFailure, getRoom, getRooms } from "../src/web/api";

const reply = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status });
const fetchStub = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", fetchStub);
});
afterEach(() => {
  fetchStub.mockReset();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test("a 503 then a 200 resolves after one retry, 1.5 seconds later", async () => {
  fetchStub.mockResolvedValueOnce(reply(503)).mockResolvedValueOnce(reply(200, [{ id: "holy-week" }]));
  const rooms = getRooms();
  await vi.advanceTimersByTimeAsync(1400);
  expect(fetchStub).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(200);
  expect(await rooms).toEqual([{ id: "holy-week" }]);
});

test("a network error is retried too", async () => {
  fetchStub.mockRejectedValueOnce(new TypeError("offline")).mockResolvedValueOnce(reply(200, []));
  const rooms = getRooms();
  await vi.advanceTimersByTimeAsync(1500);
  expect(await rooms).toEqual([]);
});

test("two 503s reject with the status", async () => {
  fetchStub.mockImplementation(async () => reply(503, { error: "busy", message: "Asleep" }));
  const failure = getRooms().catch((e: unknown) => e);
  await vi.advanceTimersByTimeAsync(5000);
  const error = (await failure) as ApiFailure;
  expect(error).toBeInstanceOf(ApiFailure);
  expect(error.status).toBe(503);
  expect(error.body?.message).toBe("Asleep");
  expect(fetchStub).toHaveBeenCalledTimes(2);
});

test("a 404 rejects at once without a retry", async () => {
  fetchStub.mockImplementation(async () => reply(404, { error: "not-found", message: "No such room." }));
  await expect(getRoom("nowhere")).rejects.toMatchObject({ status: 404 });
  expect(fetchStub).toHaveBeenCalledTimes(1);
});
