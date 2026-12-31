import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import type { Query } from "../../src/worker/store";

// A fresh in-memory PostgreSQL, so constraint and conflict behaviour is the real thing.
export async function testQuery(): Promise<Query> {
  const db = new PGlite();
  await db.exec(readFileSync("db/schema.sql", "utf8"));
  return async (text, params) => (await db.query<Record<string, unknown>>(text, params)).rows;
}
