import type { ApiError, RoomDetail, RoomSummary } from "../shared/types";

const RETRY_AFTER_MS = 1500;

export class ApiFailure extends Error {
  constructor(
    readonly status: number,
    readonly body?: ApiError,
  ) {
    super(body?.message ?? `The server answered ${status}`);
  }
}

async function request(path: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(path, init);
  if (response.ok) return response;
  throw new ApiFailure(response.status, await response.json().catch(() => undefined));
}

// The free database sleeps when idle and can fail the first request that wakes it,
// so reads get one more try. A 4xx would only fail the same way again.
async function read<T>(path: string): Promise<T> {
  const response = await request(path).catch(async (error: unknown) => {
    if (error instanceof ApiFailure && error.status < 500) throw error;
    await new Promise((resolve) => setTimeout(resolve, RETRY_AFTER_MS));
    return request(path);
  });
  return response.json();
}

export function getRooms(): Promise<RoomSummary[]> {
  return read("/api/rooms");
}

export function getRoom(id: string): Promise<RoomDetail> {
  return read(`/api/rooms/${encodeURIComponent(id)}`);
}
