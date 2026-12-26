import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "../lib/go";
import { COOKIE_DOMAIN, SUBDOMAINS } from "../lib/sites";
import { one, q, UserError } from "./db";
import { mac, token } from "./crypto";
import { settings } from "./settings";
import { hasPermission, isStaff, type Permission } from "../lib/permissions";

export type User = {
  id: string; username: string; email: string; email_verified_at: Date | null; role: string; status: string; bio: string; avatar_file: string | null; banner_file: string | null;
  totp_enabled_at: Date | null; can_message: boolean; notify: Record<string, boolean>; created_at: Date; staff_role: string | null; permissions: string[];
  seller_status: string | null; session_id: string;
};
// Signing in once covers support., sell. and the other official subdomains, so the cookie is shared with them. Never point a subdomain at someone else's server.
const PREFIX = process.env.NODE_ENV !== "production" ? "" : SUBDOMAINS ? "__Secure-" : "__Host-";
const COOKIE = `${PREFIX}lt`, DEVICE = `${PREFIX}ltd`;
const base = { ...(SUBDOMAINS ? { domain: COOKIE_DOMAIN } : {}), httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/" };

export async function clientInfo() {
  const h = await headers();
  const raw = (h.get("x-forwarded-for") ?? "").split(",")[0].trim();
  return { ip: /^[0-9a-fA-F:.]{3,45}$/.test(raw) ? raw : null, ua: (h.get("user-agent") ?? "").slice(0, 300) };
}
export async function deviceId() {
  const jar = await cookies();
  let d = jar.get(DEVICE)?.value;
  if (!d) { d = token(18); jar.set(DEVICE, d, { ...base, maxAge: 60 * 60 * 24 * 365 }); }
  return mac("device:" + d);
}
export function deviceLabel(ua: string) {
  const os = /iPhone|iPad/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "Unknown system";
  const b = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Unknown browser";
  return `${b} on ${os}`;
}
export async function startSession(userId: string) {
  const { ip, ua } = await clientInfo();
  const t = token();
  await q(`INSERT INTO sessions (user_id, token_hash, ip, user_agent, device_label, expires_at) VALUES ($1,$2,$3,$4,$5, now() + interval '30 days')`, [userId, mac("session:" + t), ip, ua, deviceLabel(ua)]);
  (await cookies()).set(COOKIE, t, { ...base, maxAge: 60 * 60 * 24 * 30 });
}
export async function endSession() {
  const jar = await cookies();
  const t = jar.get(COOKIE)?.value;
  if (t) await q(`UPDATE sessions SET revoked_at = now() WHERE token_hash = $1`, [mac("session:" + t)]);
  jar.set(COOKIE, "", { ...base, maxAge: 0 });
}
/** Role behind a session cookie, for the gate in front of every request. */
export async function sessionRole(get: (name: string) => string | undefined) {
  const t = get(COOKIE);
  return t ? (await one<{ role: string }>(`SELECT u.role FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > now() AND u.status = 'active'`, [mac("session:" + t)]))?.role ?? null : null;
}
export const currentUser = cache(async (): Promise<User | null> => {
  const t = (await cookies()).get(COOKIE)?.value;
  if (!t) return null;
  const u = await one<User & { last_seen_at: Date }>(
    `SELECT u.id, u.username, u.email, u.email_verified_at, u.role, u.status, u.bio, u.avatar_file, u.banner_file, u.totp_enabled_at, u.can_message, u.notify, u.created_at,
            r.name AS staff_role, COALESCE(r.permissions, '{}') AS permissions, sp.status AS seller_status, s.id AS session_id, s.last_seen_at
       FROM sessions s JOIN users u ON u.id = s.user_id LEFT JOIN staff_roles r ON r.id = u.staff_role_id LEFT JOIN seller_profiles sp ON sp.user_id = u.id
      WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > now() AND u.status = 'active'`, [mac("session:" + t)]);
  if (u && Date.now() - new Date(u.last_seen_at).getTime() > 5 * 60_000) await q(`UPDATE sessions SET last_seen_at = now() WHERE id = $1`, [u.session_id]);
  return u;
});
/** For pages: sends visitors to sign in, and unverified members to the code screen. */
export async function requireUser(next = "/account"): Promise<User> {
  const u = await currentUser();
  if (!u) redirect(`/login?next=${encodeURIComponent(next)}`);
  if (!u.email_verified_at) redirect("/verify-email");
  return u;
}
export async function requireSeller(): Promise<User> {
  const u = await requireUser("/sell/dashboard");
  if (u.seller_status !== "approved") redirect("/sell");
  return u;
}
export async function requireStaff(p?: Permission): Promise<User> {
  const u = await currentUser();
  if (!u) redirect("/login?next=/admin");
  if (!isStaff(u)) redirect("/");
  if (p && !hasPermission(u, p)) redirect("/admin/no-access");
  return u;
}
/** For actions and API routes: throws instead of redirecting. Before launch only the founder may act, except where `beforeLaunch` is set. */
export async function actor(beforeLaunch = false): Promise<User> {
  const u = await currentUser();
  if (!u) throw new UserError("Your session has ended. Sign in again.");
  if (!beforeLaunch && u.role !== "founder" && (await settings()).coming_soon) throw new UserError("Lootera is not open yet.");
  if (!u.email_verified_at) throw new UserError("Verify your email address first.");
  return u;
}
export async function staffActor(p: Permission): Promise<User> {
  const u = await actor();
  if (!hasPermission(u, p)) throw new UserError("Your role does not allow this.");
  return u;
}
