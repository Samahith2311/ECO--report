// Runs one SQL file against DATABASE_URL. Used by: npm run db:schema / npm run db:seed
// All statements in the file run as one implicit transaction: it applies fully or not at all.
import { readFileSync } from "node:fs";
import pg from "pg";

const file = process.argv[2];
if (!file) throw new Error("Usage: node scripts/db-run.mjs <file.sql>");
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set (put it in .env.local).");

const url = new URL(process.env.DATABASE_URL);
url.searchParams.set("sslmode", "verify-full");

const client = new pg.Client({ connectionString: url.toString() });
await client.connect();
try {
  await client.query(readFileSync(file, "utf8"));
  console.log(`${file}: done`);
} finally {
  await client.end();
}
