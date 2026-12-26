import { redirect } from "next/navigation";
import { logout, resendVerify, verify } from "@/app/actions/auth";
import { Form } from "@/components/form";
import { currentUser } from "@/server/session";
export const metadata = { title: "Verify your email" };
export default async function Page() {
  const u = await currentUser(); if (!u) redirect("/login"); if (u.email_verified_at) redirect("/account");
  return <><h1 className="text-2xl font-semibold">Check your email</h1><p className="mt-1 mb-6 text-soft">We sent a six-digit code to <span className="font-medium text-ink">{u.email}</span>. It works for 15 minutes.</p><Form action={verify} submit="Verify email" size="full"><label className="block"><span className="label">Code</span><input name="code" inputMode="numeric" pattern="\d{6}" maxLength={6} className="field num text-lg tracking-[0.4em]" required autoComplete="one-time-code" autoFocus /></label></Form><div className="mt-5 flex items-start justify-between"><Form action={resendVerify} submit="Send a new code" tone="ghost" size="sm" className="-ml-3" /><form action={logout}><button className="btn btn-ghost btn-sm -mr-3">Sign out</button></form></div></>;
}
