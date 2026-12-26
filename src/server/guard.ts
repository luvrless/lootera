import { one, q, UserError, type Tx } from "./db";
import { sha256 } from "./crypto";

/** Fixed-window limiter in Postgres, so it holds across serverless instances. */
export async function limit(key: string, max: number, seconds: number) {
  const r = await one<{ hits: number }>(
    `INSERT INTO rate_limits (key, hits, resets_at) VALUES ($1, 1, now() + make_interval(secs => $2))
     ON CONFLICT (key) DO UPDATE SET
       hits = CASE WHEN rate_limits.resets_at < now() THEN 1 ELSE rate_limits.hits + 1 END,
       resets_at = CASE WHEN rate_limits.resets_at < now() THEN now() + make_interval(secs => $2) ELSE rate_limits.resets_at END
     RETURNING hits`, [sha256(key), seconds]);
  if (r!.hits > max) throw new UserError("Too many attempts. Wait a few minutes and try again.");
}

export async function audit(actor: { id: string; role: string } | null, action: string, target?: [string, string] | null, metadata: Record<string, unknown> = {}, on?: Tx) {
  await q(`INSERT INTO audit_log (actor_id, actor_role, action, target_type, target_id, metadata) VALUES ($1,$2,$3,$4,$5,$6)`,
    [actor?.id ?? null, actor?.role ?? null, action, target?.[0] ?? null, target?.[1] ?? null, metadata], on);
}
