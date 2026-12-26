"use client";
import Link from "@/components/link";
import { useState } from "react";
import { signup } from "@/app/actions/auth";
import { Form } from "./form";
export function CodesPanel({ codes, next, nextLabel }: { codes: string[]; next?: string; nextLabel?: string }) {
  const [saved, setSaved] = useState(false), [copied, setCopied] = useState(false); const text = codes.join("\n");
  return <div><p className="text-soft">Each code gets you in once if you lose your authenticator. This is the only time we can show them.</p>
    <ul className="card num my-4 grid grid-cols-2 gap-x-6 gap-y-2 p-4 font-mono text-[15px]">{codes.map((c) => <li key={c}>{c}</li>)}</ul>
    <div className="flex gap-2"><button type="button" className="btn btn-plain btn-sm" onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true))}>{copied ? "Copied" : "Copy"}</button><a className="btn btn-plain btn-sm" download="lootera-recovery-codes.txt" href={`data:text/plain;charset=utf-8,${encodeURIComponent(text)}`}>Download</a></div>
    {next && <><label className="mt-6 flex items-start gap-3 text-sm"><input type="checkbox" className="mt-0.5 size-4 accent-accent" checked={saved} onChange={(e) => setSaved(e.target.checked)} />I stored these somewhere safe</label>{saved ? <a href={next} className="btn btn-primary btn-lg mt-4 w-full">{nextLabel}</a> : <button disabled className="btn btn-primary btn-lg mt-4 w-full">{nextLabel}</button>}</>}</div>;
}
export function SignupForm() {
  const [codes, setCodes] = useState<string[] | null>(null);
  if (codes) return <><h1 className="mb-2 text-2xl font-semibold">Save your recovery codes</h1><CodesPanel codes={codes} next="/verify-email" nextLabel="Continue to email verification" /></>;
  return <><h1 className="text-2xl font-semibold">Create your account</h1><p className="mt-1 mb-6 text-soft">Already have one? <Link className="link" href="/login">Sign in</Link></p>
    <Form action={signup} submit="Create account" size="full" onDone={(r) => setCodes((r.data as { codes: string[] }).codes)}>
      <label className="block"><span className="label">Username</span><input name="username" className="field" required minLength={3} maxLength={32} pattern="[A-Za-z0-9]+" title="Letters and numbers only" autoComplete="username" /><span className="hint block">Letters and numbers only. Everyone can see it.</span></label>
      <label className="block"><span className="label">Email</span><input name="email" type="email" className="field" required autoComplete="email" /></label>
      <label className="block"><span className="label">Password</span><input name="password" type="password" className="field" required minLength={10} autoComplete="new-password" /><span className="hint block">At least 10 characters.</span></label>
      <label className="flex items-start gap-3 text-sm text-soft"><input type="checkbox" name="terms" required className="mt-0.5 size-4 accent-accent" /><span>I accept the <Link className="link" href="/legal/terms" target="_blank">Terms of Service</Link> and have read the <Link className="link" href="/legal/privacy" target="_blank">Privacy Policy</Link>.</span></label>
    </Form></>;
}
