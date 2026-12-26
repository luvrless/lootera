// Applies migrations/*.sql in order, each in its own transaction. Safe to rerun.
import { readdirSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import pg from "pg";
export async function migrate(url: string, log = console.log) {
  const db = new pg.Client({ connectionString: url });
  await db.connect();
  try {
    await db.query("SELECT pg_advisory_lock(728431)");
    await db.query("CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())");
    const done = new Set((await db.query("SELECT name FROM schema_migrations")).rows.map((r) => r.name));
    for (const f of readdirSync("migrations").filter((f) => f.endsWith(".sql")).sort()) {
      const name = f.slice(0, -4);
      if (done.has(name)) continue;
      await db.query("BEGIN");
      try {
        await db.query(readFileSync(`migrations/${f}`, "utf8"));
        await db.query("INSERT INTO schema_migrations (name) VALUES ($1) ON CONFLICT DO NOTHING", [name]);
        await db.query("COMMIT");
        log("applied", name);
      } catch (e) { await db.query("ROLLBACK"); throw new Error(`${name}: ${(e as Error).message}`); }
    }
  } finally { await db.end(); }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.env.DATABASE_URL) { console.error("DATABASE_URL is not set."); process.exit(1); }
  await migrate(process.env.DATABASE_URL);
}
