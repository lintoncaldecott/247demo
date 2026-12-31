import { readFileSync } from "node:fs";
import { neonQuery, resetToSeed } from "../src/worker/store";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
const query = neonQuery(url);

// Neon's HTTP driver runs one statement per request.
const statements = readFileSync("db/schema.sql", "utf8").split(/;\s*$/m).filter((s) => s.trim());
for (const statement of statements) await query(statement);
await resetToSeed(query);
console.log("Schema applied; seed restored.");
