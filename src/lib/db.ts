// The one shared PostgreSQL pool (Neon). "server-only" makes the build fail if a client
// component ever imports this file, so the database is only reached from the server.
import "server-only";
import pg from "pg";

// pg turns dates into JS Date objects by default. The pages expect plain strings instead:
// "2026-11-21" for a date and an ISO string for a timestamp.
const DATE_OID = 1082;
const TIMESTAMPTZ_OID = 1184;
const parseTimestamptz = pg.types.getTypeParser(TIMESTAMPTZ_OID);
pg.types.setTypeParser(DATE_OID, (v) => v);
pg.types.setTypeParser(TIMESTAMPTZ_OID, (v) => (parseTimestamptz(v) as Date).toISOString());

function connectionString() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set.");
  const url = new URL(process.env.DATABASE_URL);
  url.searchParams.set("sslmode", "verify-full"); // TLS with full certificate and host name check
  return url.toString();
}

function createPool() {
  const p = new pg.Pool({ connectionString: connectionString(), max: 5 });
  // Neon closes idle connections when the database sleeps. Without this listener that
  // error would crash the server; the pool opens a fresh connection on the next query.
  p.on("error", (err) => console.error("Idle database connection closed:", err.message));
  return p;
}

// Dev hot reload re-runs this file, so keep the pool on globalThis to avoid opening a new one each time.
const g = globalThis as typeof globalThis & { ecoPool?: pg.Pool };
export const pool = (g.ecoPool ??= createPool());
