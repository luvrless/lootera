"use client";
import { useEffect, useState, useTransition } from "react";
import { browserSupportsWebAuthn, startAuthentication, startRegistration } from "@simplewebauthn/browser";
import { CircleAlert, CircleCheck, Fingerprint, LoaderCircle } from "lucide-react";
import * as A from "@/app/actions/passkeys";
import { ago } from "@/lib/format";
import { Form } from "./form";
import { Window } from "./window";
/** Plain words for what the browser reports. Closing the prompt is a normal choice. */
const why = (e: unknown) => {
  const n = (e as Error)?.name;
  return n === "InvalidStateError" ? "This device already has a passkey for your account." : n === "NotAllowedError" || n === "AbortError" ? "The passkey prompt was closed or timed out. Try again when you are ready." : "Your browser could not use a passkey here.";
};
const Problem = ({ text }: { text: string }) => <p role="alert" className="flex items-start gap-2 text-sm text-bad"><CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />{text}</p>;
const useSupport = () => { const [ok, set] = useState<boolean | null>(null); useEffect(() => set(browserSupportsWebAuthn()), []); return ok; };

export function PasskeyLogin({ next }: { next: string }) {
  const ok = useSupport(), [busy, go] = useTransition(), [error, set] = useState("");
  if (ok === false) return null;
  const start = () => { set(""); go(async () => {
    const r = await A.loginOptions(); if (r?.error) return set(r.error);
    let answer; try { answer = await startAuthentication({ optionsJSON: (r!.data as { options: Parameters<typeof startAuthentication>[0]["optionsJSON"] }).options }); } catch (e) { return set(why(e)); }
    const done = await A.loginWithPasskey(answer, next); if (done?.error) set(done.error);
  }); };
  return <div className="mt-5 space-y-3"><div className="flex items-center gap-3 text-sm text-faint before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">or</div>
    <button type="button" className="btn btn-plain btn-lg w-full" disabled={busy || !ok} onClick={start}>{busy ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : <Fingerprint className="size-5" aria-hidden />}Sign in with a passkey</button>
    {error && <Problem text={error} />}</div>;
}

type Key = { id: string; name: string; created_at: Date; last_used_at: Date | null };
const Password = () => <label className="block"><span className="label">Current password</span><input name="password" type="password" required autoComplete="current-password" className="field" /></label>;
export function Passkeys({ keys }: { keys: Key[] }) {
  const ok = useSupport(), [busy, go] = useTransition(), [note, set] = useState<{ error?: string; ok?: string } | null>(null), [round, again] = useState(0);
  const create = (data: unknown, name: string) => go(async () => {
    let answer; try { answer = await startRegistration({ optionsJSON: (data as { options: Parameters<typeof startRegistration>[0]["optionsJSON"] }).options }); } catch (e) { return set({ error: why(e) }); }
    const r = await A.finishAdd(answer, name); set(r?.error ? { error: r.error } : { ok: "Passkey added. You can use it the next time you sign in." }); if (!r?.error) again((n) => n + 1);
  });
  return <div className="space-y-5">
    <p className="max-w-[62ch] text-sm text-soft">Sign in with your fingerprint, face or device PIN instead of your password and code. Your fingerprint and face never leave your device.</p>
    {!!keys.length && <ul className="divide-y divide-line rounded-ctl border border-line">{keys.map((k) => <li key={k.id} className="flex items-center justify-between gap-4 px-4 py-3 text-sm"><span className="min-w-0"><span className="block truncate font-medium">{k.name}</span><span className="block text-faint">Added {ago(k.created_at)}, {k.last_used_at ? `last used ${ago(k.last_used_at)}` : "not used yet"}</span></span>
      <Window title="Remove passkey" label="Remove" className="btn btn-plain btn-sm shrink-0"><Form action={A.remove} submit="Remove passkey" tone="bad"><p className="text-sm text-soft">"{k.name}" will stop working for sign-in. You can still use your password.</p><input type="hidden" name="id" value={k.id} /><Password /></Form></Window></li>)}</ul>}
    {ok === false ? <p className="text-sm text-faint">This browser does not support passkeys.</p> : <Add key={round} busy={busy || !ok} onReady={(d, n) => { set(null); create(d, n); }} />}
    <div aria-live="polite" className="empty:hidden">{busy ? <p className="flex items-center gap-2 text-sm text-soft"><LoaderCircle className="size-4 animate-spin" aria-hidden />Follow the prompt on your device.</p> : note?.error ? <Problem text={note.error} /> : note?.ok ? <p className="flex items-start gap-2 text-sm text-good"><CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden />{note.ok}</p> : null}</div>
  </div>;
}
function Add({ busy, onReady }: { busy: boolean; onReady: (data: unknown, name: string) => void }) {
  const [name, set] = useState("");
  return <Form action={A.startAdd} submit="Add a passkey" disabled={busy} onDone={(r) => onReady(r.data, name)}><div className="grid max-w-xl gap-4 sm:grid-cols-2"><label className="block"><span className="label">Name, optional</span><input value={name} onChange={(e) => set(e.target.value)} maxLength={60} placeholder="My phone" className="field" /></label><Password /></div></Form>;
}
