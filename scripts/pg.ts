// Starts a real Postgres 17 for development and tests from the embedded-postgres binaries.
// Windows cannot load them from very deep folders, so they run from a short temp path when needed.
import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { cpSync, existsSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import pg from "pg";
const url = (port: number, db: string) => `postgres://postgres:postgres@127.0.0.1:${port}/${db}`;
function binaries() {
  const platform = process.platform === "win32" ? "windows" : process.platform;
  const main = createRequire(import.meta.url).resolve("embedded-postgres");
  const native = join(dirname(main), "..", "..", "@embedded-postgres", `${platform}-${process.arch}`, "native");
  if (process.platform !== "win32" || native.length < 120) return join(native, "bin");
  const short = join(tmpdir(), "ltpg17");
  if (!existsSync(join(short, "ready"))) { cpSync(native, short, { recursive: true }); mkdirSync(join(short, "ready")); }
  return join(short, "bin");
}
export async function startPostgres(dataDir: string, port: number, database: string) {
  const bin = binaries(), exe = process.platform === "win32" ? ".exe" : "";
  if (!existsSync(join(dataDir, "PG_VERSION"))) {
    mkdirSync(dirname(dataDir), { recursive: true });
    const r = spawnSync(join(bin, "initdb" + exe), ["-D", dataDir, "-U", "postgres", "--auth=trust", "--encoding=UTF8", "--locale=C", "--no-sync"], { encoding: "utf8" });
    if (r.status !== 0) throw new Error(`initdb failed (${r.status}): ${r.stderr || r.error?.message}`);
  }
  let log = "";
  const p: ChildProcess = spawn(join(bin, "postgres" + exe), ["-D", dataDir, "-p", String(port), "-h", "127.0.0.1"], { stdio: ["ignore", "ignore", "pipe"] });
  p.stderr!.on("data", (d) => { log = (log + d).slice(-4000); });
  for (let i = 0; ; i++) {
    const c = new pg.Client({ connectionString: url(port, "postgres") });
    try {
      await c.connect();
      if (!(await c.query("SELECT 1 FROM pg_database WHERE datname=$1", [database])).rowCount) await c.query(`CREATE DATABASE ${database}`);
      await c.end(); break;
    } catch (e) { await c.end().catch(() => {}); if (i > 60 || p.exitCode !== null) throw new Error(`Postgres did not start: ${log || (e as Error).message}`); await new Promise((r) => setTimeout(r, 250)); }
  }
  return { url: url(port, database), stop: () => new Promise<void>((res) => { p.once("exit", () => res()); spawnSync(join(bin, "pg_ctl" + exe), ["-D", dataDir, "stop", "-m", "fast"]); setTimeout(res, 5000).unref(); }) };
}
