"use client";
import { useState } from "react";
import * as A from "@/app/actions/account";
import { Form } from "./form";
import { CodesPanel } from "./signup-form";
const Code = () => <label className="block"><span className="label">Six-digit code</span><input name="code" inputMode="numeric" maxLength={6} required autoComplete="one-time-code" className="field num max-w-40 tracking-widest" /></label>;
const Pass = ({ label = "Current password" }) => <label className="block"><span className="label">{label}</span><input name="password" type="password" required autoComplete="current-password" className="field max-w-sm" /></label>;
export function PasswordForm() { const [sent, set] = useState(false); return sent ? <Form action={A.changePassword} submit="Change password" reset><p className="text-sm text-soft">Enter the code we emailed you.</p><Code /><label className="block"><span className="label">New password</span><input name="password" type="password" required minLength={10} autoComplete="new-password" className="field max-w-sm" /></label></Form> : <Form action={A.passwordCode} submit="Email me a code" tone="plain" onDone={() => set(true)}><p className="text-sm text-soft">We send a code to your email before the password can change. Every other device is signed out.</p></Form>; }
export function EmailForm({ email }: { email: string }) {
  const [step, set] = useState(0);
  if (step === 3) return <p className="text-good">Your email address was changed.</p>;
  return <><p className="mb-4 text-sm text-soft">{["Now: " + email, "Enter the code sent to your current address.", "Now enter the code sent to the new address."][step]}</p>{step === 0 && <Form action={A.emailStart} submit="Continue" tone="plain" onDone={() => set(1)}><label className="block"><span className="label">New email</span><input name="email" type="email" required className="field max-w-sm" /></label><Pass /></Form>}{step === 1 && <Form key="a" action={A.emailOld} submit="Confirm current address" onDone={() => set(2)}><Code /></Form>}{step === 2 && <Form key="b" action={A.emailNew} submit="Finish" onDone={() => set(3)}><Code /></Form>}</>;
}
export function TwoFactor({ on }: { on: boolean }) {
  const [s, set] = useState<{ secret: string; qr: string } | null>(null);
  if (on) return <Form action={A.totpOff} submit="Turn off" tone="bad"><p className="text-sm text-good">On. Signing in needs a code from your authenticator app.</p><Pass /></Form>;
  if (!s) return <Form action={A.totpStart} submit="Set up authenticator" onDone={(r) => set(r.data as { secret: string; qr: string })}><p className="text-sm text-soft">Works with Google Authenticator, 1Password, Authy and similar apps.</p></Form>;
  return <div className="flex flex-wrap gap-6"><img src={s.qr} alt="QR code for your authenticator app" className="size-44 rounded-ctl" /><div className="min-w-60 flex-1"><p className="text-sm text-soft">Scan this, or type the key into your app:</p><p className="my-3 font-mono text-sm break-all">{s.secret}</p><Form action={A.totpFinish} submit="Turn on"><Code /></Form></div></div>;
}
export function Recovery({ left }: { left: number }) { const [c, set] = useState<string[] | null>(null); return c ? <CodesPanel codes={c} /> : <Form action={A.newCodes} submit="Replace codes" tone="plain" onDone={(r) => set((r.data as { codes: string[] }).codes)}><p className="text-sm text-soft">{left} of 6 unused. New codes replace all old ones.</p><Pass /></Form>; }
export function DeleteAccount() { const [sent, set] = useState(false); return sent ? <Form action={A.removeAccount} submit="Delete my account" tone="bad" confirm="Delete your account for good? This cannot be undone."><Code /><Pass /></Form> : <Form action={A.deleteCode} submit="Start account deletion" tone="bad" onDone={() => set(true)}><p className="text-sm text-soft">Removes your profile, listings and personal details. Order records stay as long as the law requires.</p></Form>; }
