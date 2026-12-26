import pg from "pg";

// bigint and numeric counters are safe as JS numbers at our scale (cents < 2^53).
pg.types.setTypeParser(20, Number);
pg.types.setTypeParser(1700, Number);

const g = globalThis as unknown as { __pool?: pg.Pool };
export function pool() {
  if (!g.__pool) {
    if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not configured");
    g.__pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 8, idleTimeoutMillis: 20_000, connectionTimeoutMillis: 8_000 });
    g.__pool.on("error", (e) => console.error("[db] idle client error", e.message));
  }
  return g.__pool;
}
export type Tx = pg.PoolClient;
type Runner = { query: pg.Pool["query"] | pg.PoolClient["query"] };
/* eslint-disable @typescript-eslint/no-explicit-any */
export async function q<T = any>(sql: string, params: unknown[] = [], on?: Runner): Promise<T[]> {
  const r = await (on ?? pool()).query(sql as any, params as any);
  return (r as any).rows as T[];
}
export async function one<T = any>(sql: string, params: unknown[] = [], on?: Runner): Promise<T | null> {
  return (await q<T>(sql, params, on))[0] ?? null;
}
export async function tx<T>(fn: (c: Tx) => Promise<T>): Promise<T> {
  const c = await pool().connect();
  try {
    await c.query("BEGIN");
    const out = await fn(c);
    await c.query("COMMIT");
    return out;
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}
/** An error whose message is safe to show to the person who triggered it. */
export class UserError extends Error {}
