// Idempotent founder bootstrap. Reads FOUNDER_EMAIL / FOUNDER_PASSWORD from env only.
// Never logs either value. No-op if a bootstrap founder already exists.
import pg from "pg";
import argon2 from "argon2";
const { DATABASE_URL, FOUNDER_EMAIL, FOUNDER_PASSWORD } = process.env;
if (!DATABASE_URL || !FOUNDER_EMAIL || !FOUNDER_PASSWORD) {
  console.error("Missing required environment configuration."); process.exit(1);
}
if (FOUNDER_PASSWORD.length < 12) { console.error("Founder password too weak."); process.exit(1); }
const db = new pg.Client({ connectionString: DATABASE_URL });
await db.connect();
try {
  const hash = await argon2.hash(FOUNDER_PASSWORD, { type: argon2.argon2id, memoryCost: 65536, timeCost: 3, parallelism: 1 });
  const r = await db.query(
    `INSERT INTO users (username, email, email_verified_at, password_hash, role, is_bootstrap_founder)
     VALUES ('founder' || substr(md5(random()::text),1,6), $1, now(), $2, 'founder', true)
     ON CONFLICT DO NOTHING RETURNING id`, [FOUNDER_EMAIL, hash]);
  if (r.rowCount) {
    await db.query(`INSERT INTO audit_log (actor_id, actor_role, action) VALUES ($1,'founder','founder.bootstrap')`, [r.rows[0].id]);
    console.log("Founder account created.");
  } else console.log("Founder already provisioned; nothing to do.");
} finally { await db.end(); }
