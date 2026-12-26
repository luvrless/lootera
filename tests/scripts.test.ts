import pg from "pg";
import { describe, expect, it } from "vitest";
import { backup } from "../scripts/backup-sync";
import { bootstrap } from "../scripts/bootstrap-founder";
import { migrate } from "../scripts/migrate";
// These use their own databases so other test files cannot change the data underneath them.
async function fresh(name: string) { const c = new pg.Client({ connectionString: process.env.DATABASE_URL }); await c.connect(); await c.query(`CREATE DATABASE ${name}`); await c.end(); const u = new URL(process.env.DATABASE_URL!); u.pathname = `/${name}`; return u.toString(); }
const sql = async (url: string, s: string) => { const c = new pg.Client({ connectionString: url }); await c.connect(); try { return (await c.query(s)).rows; } finally { await c.end(); } };
describe("founder bootstrap", () => {
  it("creates one founder, is safe to rerun, and never promotes an existing member", async () => {
    const DATABASE_URL = await fresh("boot"); await migrate(DATABASE_URL, () => {}); const env = { DATABASE_URL, FOUNDER_USERNAME: "bossman", FOUNDER_EMAIL: "Boss@Example.test", FOUNDER_PASSWORD: "a-long-test-password" };
    await expect(bootstrap({ ...env, FOUNDER_PASSWORD: "short" })).rejects.toThrow(/12/); await sql(DATABASE_URL, `INSERT INTO users (username,email,password_hash) VALUES ('someone','boss@example.test','x')`); await expect(bootstrap(env)).rejects.toThrow(/already uses/); expect((await sql(DATABASE_URL, `SELECT role FROM users WHERE username='someone'`))[0].role).toBe("customer");
    await sql(DATABASE_URL, `DELETE FROM users`); expect(await bootstrap(env)).toBe("created"); expect(await bootstrap({ ...env, FOUNDER_USERNAME: "other", FOUNDER_EMAIL: "other@example.test" })).toBe("exists"); const u = await sql(DATABASE_URL, `SELECT role, password_hash FROM users`); expect(u).toHaveLength(1); expect(u[0].password_hash).toMatch(/^\$argon2id\$/);
  });
  it("promotes the owner's own account only when asked and only with a confirmed email", async () => {
    const DATABASE_URL = await fresh("promote"); await migrate(DATABASE_URL, () => {}); const env = { DATABASE_URL, FOUNDER_USERNAME: "owner", FOUNDER_EMAIL: "Owner@Example.test", FOUNDER_PROMOTE: "yes" };
    await sql(DATABASE_URL, `INSERT INTO users (username,email,password_hash) VALUES ('owner','owner@example.test','x'),('other','other@example.test','x')`); await expect(bootstrap(env)).rejects.toThrow(/confirmed email/);
    await sql(DATABASE_URL, `UPDATE users SET email_verified_at=now()`); await expect(bootstrap({ ...env, FOUNDER_USERNAME: "other" })).rejects.toThrow(/Nothing was changed/); expect(await bootstrap(env)).toBe("promoted"); expect(await bootstrap(env)).toBe("exists");
    expect(await sql(DATABASE_URL, `SELECT username FROM users WHERE role='founder'`)).toEqual([{ username: "owner" }]); expect(await sql(DATABASE_URL, `SELECT 1 FROM audit_log WHERE action='founder.promote'`)).toHaveLength(1);
  });
});
describe("backup", () => {
  it("copies and verifies, stays rerunnable, and refuses a live or identical target", async () => {
    const A = await fresh("bk_a"), B = await fresh("bk_b"); await migrate(A, () => {}); await sql(A, `INSERT INTO users (username,email,password_hash) VALUES ('alpha','a@x.test','h'); INSERT INTO files (owner_id,scope,mime,size,bytes) SELECT id,'public','image/webp',3,'\\x00ff10' FROM users; INSERT INTO audit_log (actor_id,actor_role,action) SELECT id,'founder','one' FROM users; INSERT INTO sessions (user_id,token_hash,expires_at) SELECT id,'t',now() FROM users`);
    const r = await backup(A, B, { log: () => {} }); expect(r.users).toBe(1); expect(await sql(B, `SELECT 1 FROM sessions`)).toHaveLength(0); expect((await sql(B, `SELECT encode(bytes,'hex') h FROM files`))[0].h).toBe("00ff10"); await sql(A, `UPDATE users SET username='beta'`); await backup(A, B, { log: () => {} }); expect((await sql(B, `SELECT username FROM users`))[0].username).toBe("beta");
    await sql(B, `INSERT INTO audit_log (action) VALUES ('live')`); await expect(backup(A, B, { log: () => {} })).rejects.toThrow(/newer activity/); await expect(backup(A, A)).rejects.toThrow(/is the primary/); expect((await sql(B, `SELECT count(*)::int n FROM pg_tables WHERE schemaname='public' AND NOT rowsecurity`))[0].n).toBe(0);
  });
});
