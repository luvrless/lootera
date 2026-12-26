import { unstable_rethrow } from "next/navigation";
import { UserError } from "@/server/db";
import type { Result } from "@/components/form";
/** Known problems reach the person in plain words; everything else is logged with a reference and stays private. */
export async function run(fn: () => Promise<Result | string | void>): Promise<Result> {
  try { const r = await fn(); return typeof r === "string" ? { ok: r } : (r ?? {}); }
  catch (e) {
    unstable_rethrow(e);
    if (e instanceof UserError) return { error: e.message };
    const ref = Math.random().toString(36).slice(2, 8);
    console.error(`[action ${ref}]`, e);
    return { error: `Something went wrong on our side. Nothing was changed. Reference ${ref}.` };
  }
}
export const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
export const raw = (f: FormData, k: string) => String(f.get(k) ?? "");
export const uuid = (f: FormData, k: string) => { const v = str(f, k); if (!/^[0-9a-f-]{36}$/i.test(v)) throw new UserError("That item could not be found."); return v; };
/** "12.50" or "12,50" to 1250 without floating point. */
export function cents(v: string): number {
  const m = v.trim().replace(",", ".").match(/^(\d{1,7})(?:\.(\d{1,2}))?$/);
  if (!m) throw new UserError("Enter an amount like 12.50.");
  return Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0") || 0);
}
export const safeNext = (v: string) => (/^\/(?![/\\])[\w\-./?=&%#]*$/.test(v) ? v : "/");
