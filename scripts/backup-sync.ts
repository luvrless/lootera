// Copies the primary database into the standby and proves the copy matches. See docs/BACKUP.md.
// One consistent snapshot in, one transaction out: a failed run leaves the previous copy untouched.
import { pathToFileURL } from "node:url";
import pg from "pg";
import { migrate } from "./migrate";
const SKIP = ["schema_migrations", "sessions", "rate_limits", "email_codes"]; // short-lived; members sign in again after a failover
const id = (s: string) => `"${s.replace(/"/g, '""')}"`;
export async function backup(source: string, target: string, o: { force?: boolean; log?: (s: string) => void } = {}) {
  const log = o.log ?? console.log; const at = (u: string) => { const x = new URL(u); return `${x.hostname}:${x.port}${x.pathname}`; };
  if (at(source) === at(target)) throw new Error("The backup address is the primary database. Nothing was changed.");
  await migrate(target, () => {});
  const a = new pg.Client({ connectionString: source }), b = new pg.Client({ connectionString: target }); await a.connect(); await b.connect();
  try {
    for (const c of [a, b]) await c.query("SET timezone='UTC'; SET extra_float_digits=1; SET bytea_output='hex'");
    await a.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const last = async (c: pg.Client) => Number((await c.query("SELECT COALESCE(max(id),0) n FROM audit_log")).rows[0].n);
    if (!o.force && (await last(b)) > (await last(a))) throw new Error("The backup has newer activity than the primary, so it may be live after a failover. Nothing was changed. Use --force only if you are sure.");
    const tables: string[] = (await a.query("SELECT tablename t FROM pg_tables WHERE schemaname='public' ORDER BY 1")).rows.map((r) => r.t).filter((t) => !SKIP.includes(t));
    await b.query("BEGIN"); await b.query("SET LOCAL session_replication_role = replica"); // skips append-only triggers and foreign keys while loading
    // Supabase publishes the public schema over HTTP. Nothing here may be readable that way.
    for (const t of [...tables, ...SKIP]) await b.query(`ALTER TABLE ${id(t)} ENABLE ROW LEVEL SECURITY`);
    for (const r of (await b.query("SELECT rolname FROM pg_roles WHERE rolname IN ('anon','authenticated')")).rows) await b.query(`REVOKE ALL ON ALL TABLES IN SCHEMA public FROM ${id(r.rolname)}; REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM ${id(r.rolname)}`);
    await b.query(`TRUNCATE ${[...tables, ...SKIP.slice(1)].map(id).join(",")}`);
    const report: Record<string, number> = {};
    for (const t of tables) {
      const cols = (await a.query(`SELECT column_name c FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 AND is_generated='NEVER' ORDER BY ordinal_position`, [t])).rows.map((r) => id(r.c)).join(",");
      await a.query(`DECLARE cur NO SCROLL CURSOR FOR SELECT to_jsonb(t)::text j FROM ${id(t)} t`);
      for (;;) { const r = (await a.query(`FETCH ${t === "files" ? 5 : 1000} FROM cur`)).rows; if (!r.length) break; await b.query(`INSERT INTO ${id(t)} (${cols}) OVERRIDING SYSTEM VALUE SELECT ${cols} FROM jsonb_populate_recordset(NULL::${id(t)}, $1::jsonb)`, [`[${r.map((x) => x.j).join(",")}]`]); }
      await a.query("CLOSE cur");
      const sum = `SELECT count(*)::int n, COALESCE(md5(string_agg(h, '' ORDER BY h)),'') h FROM (SELECT md5(to_jsonb(t)::text) h FROM ${id(t)} t) x`; const [x, y] = [(await a.query(sum)).rows[0], (await b.query(sum)).rows[0]];
      if (x.n !== y.n || x.h !== y.h) throw new Error(`${t} does not match after copying (${x.n} and ${y.n} rows). The previous backup was kept.`); report[t] = x.n;
    }
    for (const s of (await a.query("SELECT sequencename s, last_value v FROM pg_sequences WHERE schemaname='public' AND last_value IS NOT NULL")).rows) await b.query("SELECT setval($1::regclass, $2::bigint)", [id(s.s), s.v]);
    await b.query("COMMIT"); log(`Backup verified: ${tables.length} tables, ${Object.values(report).reduce((m, n) => m + n, 0)} rows.`); return report;
  } catch (e) { await b.query("ROLLBACK").catch(() => {}); throw e; } finally { await a.end(); await b.end(); }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { DATABASE_URL, DATABASE_URL_BACKUP } = process.env; if (!DATABASE_URL || !DATABASE_URL_BACKUP) { console.error("Set DATABASE_URL and DATABASE_URL_BACKUP."); process.exit(1); }
  try { await backup(DATABASE_URL, DATABASE_URL_BACKUP, { force: process.argv.includes("--force") }); } catch (e) { console.error((e as Error).message); process.exit(1); }
}
