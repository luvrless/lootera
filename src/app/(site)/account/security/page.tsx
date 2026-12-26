import { revokeSession } from "@/app/actions/account";
import { Form } from "@/components/form";
import { Passkeys } from "@/components/passkeys";
import { EmailForm, PasswordForm, Recovery, TwoFactor } from "@/components/security";
import { PageHead, Pill, Section } from "@/components/ui";
import { one, q } from "@/server/db";
import { listPasskeys } from "@/server/passkeys";
import { deviceLabel, requireUser } from "@/server/session";
import { ago } from "@/lib/format";
export const metadata = { title: "Security" };
export default async function Page() {
  const u = await requireUser("/account/security"); const [ses, log, codes, keys] = await Promise.all([q<{ id: string; device_label: string; ip: string | null; last_seen_at: Date }>(`SELECT id, device_label, host(ip) ip, last_seen_at FROM sessions WHERE user_id=$1 AND revoked_at IS NULL AND expires_at>now() ORDER BY last_seen_at DESC`, [u.id]), q<{ id: number; success: boolean; ip: string | null; user_agent: string; created_at: Date }>(`SELECT id, success, host(ip) ip, user_agent, created_at FROM login_events WHERE user_id=$1 ORDER BY id DESC LIMIT 12`, [u.id]), one<{ n: number }>(`SELECT count(*) n FROM recovery_codes WHERE user_id=$1 AND used_at IS NULL AND invalidated_at IS NULL`, [u.id]), listPasskeys(u.id)]);
  const P = ({ children }: { children: React.ReactNode }) => <div className="p-5">{children}</div>;
  return <><PageHead title="Security" /><div className="space-y-5"><Section title="Passkeys"><P><Passkeys keys={keys} /></P></Section><Section title="Two-factor authentication"><P><TwoFactor on={!!u.totp_enabled_at} /></P></Section><Section title="Recovery codes"><P><Recovery left={codes!.n} /></P></Section><div className="grid items-start gap-5 xl:grid-cols-2"><Section title="Password"><P><PasswordForm /></P></Section><Section title="Email address"><P><EmailForm email={u.email} /></P></Section></div>
    <Section title="Signed-in devices" action={ses.length > 1 && <Form action={revokeSession} submit="Sign out others" tone="ghost" size="sm" className=""><input type="hidden" name="id" value="others" /></Form>}><ul className="divide-y divide-line">{ses.map((s) => <li key={s.id} className="flex items-center justify-between gap-4 px-5 py-3 text-sm"><span><span className="font-medium">{s.device_label}</span><span className="num block text-faint">{s.ip ?? "Unknown address"}, active {ago(s.last_seen_at)}</span></span>{s.id === u.session_id ? <Pill tone="good">This device</Pill> : <Form action={revokeSession} submit="Sign out" tone="plain" size="sm" className=""><input type="hidden" name="id" value={s.id} /></Form>}</li>)}</ul></Section>
    <Section title="Sign-in history"><ul className="divide-y divide-line">{log.map((l) => <li key={l.id} className="flex items-center justify-between gap-4 px-5 py-3 text-sm"><span>{deviceLabel(l.user_agent ?? "")}<span className="num block text-faint">{l.ip ?? "Unknown address"}, {ago(l.created_at)}</span></span><Pill tone={l.success ? "good" : "bad"}>{l.success ? "Signed in" : "Refused"}</Pill></li>)}{!log.length && <li className="px-5 py-4 text-sm text-faint">Your next sign-in will show here.</li>}</ul></Section></div></>;
}
