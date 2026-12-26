// Creates the founder account from FOUNDER_USERNAME, FOUNDER_EMAIL and FOUNDER_PASSWORD. Never prints any of them.
// Safe to rerun: a partial unique index allows exactly one bootstrap founder, and an existing one is left alone.
import { pathToFileURL } from "node:url";
import argon2 from "argon2";
import pg from "pg";
/** Turns the owner's own account into the founder. Asked for explicitly, needs both the name and the email to match, and the email must be confirmed first. */
async function promote(url?: string, name?: string, email?: string): Promise<"promoted" | "exists"> {
  if (!url || !name || !email) throw new Error("Set DATABASE_URL, FOUNDER_USERNAME and FOUNDER_EMAIL first.");
  const db = new pg.Client({ connectionString: url }); await db.connect();
  try {
    if ((await db.query(`SELECT 1 FROM users WHERE is_bootstrap_founder`)).rowCount) return "exists";
    await db.query("BEGIN");
    const r = await db.query(`UPDATE users SET role='founder', is_bootstrap_founder=true, staff_role_id=NULL, updated_at=now() WHERE username=$1 AND email=lower($2) AND status='active' AND email_verified_at IS NOT NULL RETURNING id`, [name, email.trim()]);
    if (!r.rowCount) { await db.query("ROLLBACK"); throw new Error("No active account with that username and a confirmed email. Nothing was changed."); }
    await db.query(`INSERT INTO audit_log (actor_id, actor_role, action) VALUES ($1,'founder','founder.promote')`, [r.rows[0].id]);
    await db.query("COMMIT"); return "promoted";
  } finally { await db.end(); }
}
export async function bootstrap(env: Record<string, string | undefined>): Promise<"created" | "promoted" | "exists"> {
  const { DATABASE_URL, FOUNDER_USERNAME, FOUNDER_EMAIL, FOUNDER_PASSWORD } = env;
  if (env.FOUNDER_PROMOTE === "yes") return promote(DATABASE_URL, FOUNDER_USERNAME, FOUNDER_EMAIL);
  if (!DATABASE_URL || !FOUNDER_USERNAME || !FOUNDER_EMAIL || !FOUNDER_PASSWORD) throw new Error("Set DATABASE_URL, FOUNDER_USERNAME, FOUNDER_EMAIL and FOUNDER_PASSWORD first.");
  if (!/^[A-Za-z0-9]{3,32}$/.test(FOUNDER_USERNAME)) throw new Error("FOUNDER_USERNAME must be 3 to 32 letters and numbers.");
  if (FOUNDER_PASSWORD.length < 12) throw new Error("FOUNDER_PASSWORD must have at least 12 characters.");
  const db = new pg.Client({ connectionString: DATABASE_URL }); await db.connect();
  try {
    if ((await db.query(`SELECT 1 FROM users WHERE is_bootstrap_founder`)).rowCount) return "exists";
    const hash = await argon2.hash(FOUNDER_PASSWORD, { type: argon2.argon2id, memoryCost: 65536, timeCost: 3, parallelism: 1 });
    await db.query("BEGIN");
    const r = await db.query(`INSERT INTO users (username, email, email_verified_at, password_hash, role, is_bootstrap_founder) VALUES ($1, lower($2), now(), $3, 'founder', true) ON CONFLICT DO NOTHING RETURNING id`, [FOUNDER_USERNAME, FOUNDER_EMAIL.trim(), hash]);
    // An ordinary account already holding the name or email is never promoted silently.
    if (!r.rowCount) { await db.query("ROLLBACK"); throw new Error("Another account already uses that username or email. Nothing was changed."); }
    await db.query(`INSERT INTO audit_log (actor_id, actor_role, action) VALUES ($1,'founder','founder.bootstrap')`, [r.rows[0].id]);
    await db.query("COMMIT"); return "created";
  } finally { await db.end(); }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { const r = await bootstrap(process.env); console.log(r === "promoted" ? "Your account is now the founder. Turn on two-factor next." : r === "created" ? "Founder account created. Sign in, turn on two-factor and save the recovery codes, then remove FOUNDER_PASSWORD from the environment." : "The founder account already exists. Nothing was changed."); }
  catch (e) { console.error((e as Error).message); process.exit(1); }
}
