import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { migrate } from "../scripts/migrate";
import { startPostgres } from "../scripts/pg";
// A throwaway Postgres 17 per run. Tests can never reach a real database.
export default async function setup() {
  const dir = mkdtempSync(join(tmpdir(), "lt-"));
  const db = await startPostgres(join(dir, "d"), 54000 + Math.floor(Math.random() * 300), "test");
  await migrate(db.url, () => {});
  Object.assign(process.env, { DATABASE_URL: db.url, DATA_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"), SESSION_SECRET: "t".repeat(40), SITE_URL: "http://localhost:3000" });
  delete process.env.RESEND_API_KEY; delete process.env.STRIPE_SECRET_KEY;
  return async () => { await db.stop(); rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); };
}
