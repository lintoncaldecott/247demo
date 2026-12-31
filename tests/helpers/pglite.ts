import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import type { Query } from "../../src/worker/store";

// A real PostgreSQL in memory, so constraint and conflict behaviour is the real thing.
// Starting one takes about a second, so each test file starts one and empties it per test.
const started = (async () => {
  const db = new PGlite();
  await db.exec(readFileSync("db/schema.sql", "utf8"));
  return db;
})();

export async function testQuery(): Promise<Query> {
  const db = await started;
  await db.exec("truncate bookings restart identity");
  return async (text, params) => (await db.query<Record<string, unknown>>(text, params)).rows;
}
