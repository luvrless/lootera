"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Result } from "@/components/form";
import { authenticate, register, requestReset, resetPassword, secondFactor, sendCode, verifyEmail, type Client } from "@/server/accounts";
import { open, seal } from "@/server/crypto";
import { UserError } from "@/server/db";
import { clientInfo, currentUser, deviceId, deviceLabel, endSession, startSession } from "@/server/session";
import { raw, run, safeNext, str } from "./run";
const client = async (): Promise<Client> => { const c = await clientInfo(); return { ...c, device: await deviceId(), label: deviceLabel(c.ua) }; };
const PENDING = "lt2fa";
export const signup = async (_: Result, f: FormData) => run(async () => {
  const { ip } = await clientInfo();
  const r = await register({ username: str(f, "username"), email: str(f, "email"), password: raw(f, "password"), terms: f.get("terms") === "on" }, ip);
  await deviceId(); await startSession(r.user.id);
  return { data: { codes: r.codes } };
});
export const login = async (_: Result, f: FormData) => run(async () => {
  const next = safeNext(str(f, "next"));
  const r = await authenticate(str(f, "identifier"), raw(f, "password"), await client());
  if (r.needs2fa) {
    (await cookies()).set(PENDING, seal(JSON.stringify({ id: r.userId, exp: Date.now() + 5 * 60_000 }), "2fa"), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/login", maxAge: 300 });
    redirect(`/login/verify?next=${encodeURIComponent(next)}`);
  }
  await startSession(r.userId); redirect(next);
});
export const loginSecond = async (_: Result, f: FormData) => run(async () => {
  const jar = await cookies(); let p: { id: string; exp: number };
  try { p = JSON.parse(open(jar.get(PENDING)?.value ?? "", "2fa")); } catch { throw new UserError("This sign-in expired. Start again."); }
  if (p.exp < Date.now()) throw new UserError("This sign-in expired. Start again.");
  await secondFactor(p.id, str(f, "code"), await client());
  jar.delete({ name: PENDING, path: "/login" }); await startSession(p.id); redirect(safeNext(str(f, "next")));
});
export async function logout() { await endSession(); redirect("/"); }
export const verify = async (_: Result, f: FormData) => run(async () => {
  const u = await currentUser(); if (!u) redirect("/login");
  await verifyEmail(u, str(f, "code")); redirect("/browse?welcome=1");
});
export const resendVerify = async (): Promise<Result> => run(async () => {
  const u = await currentUser(); if (!u) redirect("/login");
  if (u.email_verified_at) redirect("/account");
  await sendCode(u, "verify_email"); return "A new code is on its way.";
});
export const forgot = async (_: Result, f: FormData) => run(async () => {
  const email = str(f, "email"); await requestReset(email, (await clientInfo()).ip);
  redirect(`/reset`);
});
export const reset = async (_: Result, f: FormData) => run(async () => {
  await resetPassword(str(f, "email"), str(f, "code"), raw(f, "password")); redirect("/login?reset=1");
});
