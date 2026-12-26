import { mkdir, writeFile } from "node:fs/promises";
import { absolute } from "../lib/sites";
import { q, one } from "./db";
import { mac, open, seal } from "./crypto";

const SITE = () => process.env.SITE_URL ?? "https://lootera.shop";
export const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export type Row = [label: string, value: string];
export type Mail = {
  subject: string; heading: string; intro: string; code?: string; rows?: Row[]; total?: Row; quote?: string;
  button?: { label: string; href: string }; note?: string;
};
/** One layout for every template. Table based and inline styled because mail clients need it. */
export function renderMail(m: Mail) {
  const row = ([a, b]: Row, strong = false) =>
    `<tr><td style="padding:11px 0;border-top:1px solid #e4e7ea;color:${strong ? "#14181c" : "#5b656e"};font-weight:${strong ? 700 : 400}">${esc(a)}</td><td align="right" style="padding:11px 0 11px 16px;border-top:1px solid #e4e7ea;color:#14181c;font-weight:${strong ? 700 : 500}">${esc(b)}</td></tr>`;
  const href = m.button ? absolute(m.button.href) : "";
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light"><title>${esc(m.subject)}</title></head>
<body style="margin:0;background:#fbeef3;font-family:'Segoe UI',Helvetica,Arial,sans-serif;font-size:15px;line-height:1.55;color:#14181c">
<div style="display:none;max-height:0;overflow:hidden">${esc(m.intro)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:28px 14px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:540px">
<tr><td style="background:#282726;border-radius:12px 12px 0 0;padding:20px 28px;color:#f3f5f6;font-size:19px;font-weight:700"><img src="${SITE()}/brand/mark.png" alt="" width="32" height="32" style="vertical-align:middle;margin-right:10px">Lootera</td></tr>
<tr><td style="background:#ffffff;border-radius:0 0 12px 12px;padding:30px 28px">
<h1 style="margin:0 0 10px;font-size:22px;line-height:1.3">${esc(m.heading)}</h1><p style="margin:0 0 18px;color:#3d464e">${esc(m.intro)}</p>
${m.code ? `<p style="margin:0 0 18px;padding:18px;background:#fdeaf1;border-radius:8px;text-align:center;font-size:32px;font-weight:700;letter-spacing:8px;font-family:Consolas,monospace">${esc(m.code)}</p>` : ""}
${m.quote ? `<div style="margin:0 0 18px;padding:14px 16px;background:#f5f7f8;border-radius:8px;white-space:pre-wrap;word-break:break-word">${esc(m.quote)}</div>` : ""}
${m.rows?.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px;font-size:14px">${m.rows.map((r) => row(r)).join("")}${m.total ? row(m.total, true) : ""}</table>` : ""}
${m.button ? `<p style="margin:0 0 18px"><a href="${esc(href)}" style="display:inline-block;background:#eb7396;color:#2a0e18;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:8px">${esc(m.button.label)}</a></p>` : ""}
${m.note ? `<p style="margin:0;color:#5b656e;font-size:13px">${esc(m.note)}</p>` : ""}
</td></tr><tr><td style="padding:18px 28px;color:#6b757d;font-size:12px">Lootera, digital goods marketplace. This message is about your account or an order.</td></tr>
</table></td></tr></table></body></html>`;
  const text = [m.heading, "", m.intro, m.code && `\nCode: ${m.code}`, m.quote && `\n${m.quote}`, ...(m.rows ?? []).map(([a, b]) => `${a}: ${b}`), m.total && `${m.total[0]}: ${m.total[1]}`, href && `\n${m.button!.label}: ${href}`, m.note && `\n${m.note}`].filter((x) => typeof x === "string").join("\n");
  return { html, text };
}

/**
 * Queue then attempt. A provider failure never breaks the action that caused the email: the row stays queued
 * and the cron job retries it. `dedupe` makes webhook retries safe.
 */
export async function sendMail(to: string, template: string, m: Mail, opts: { userId?: string; dedupe?: string } = {}) {
  const payload = seal(JSON.stringify({ to, subject: m.subject, ...renderMail(m) }), "email");
  const row = await one<{ id: string }>(
    `INSERT INTO email_log (user_id, template, to_hash, dedupe_key, payload_enc) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (dedupe_key) DO NOTHING RETURNING id`,
    [opts.userId ?? null, template, mac(to.toLowerCase()).slice(0, 32), opts.dedupe ?? null, payload]);
  if (row) await attempt(row.id);
}
async function attempt(id: string) {
  const r = await one<{ payload_enc: string; template: string }>(
    `UPDATE email_log SET attempts = attempts + 1, next_attempt_at = now() + interval '5 minutes' * power(3, attempts) WHERE id = $1 AND status = 'queued' RETURNING payload_enc, template`, [id]);
  if (!r?.payload_enc) return;
  try {
    const p = JSON.parse(open(r.payload_enc, "email"));
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
      if (process.env.NODE_ENV === "production") throw new Error("Email provider is not configured");
      await mkdir(".outbox", { recursive: true });
      await writeFile(`.outbox/${Date.now()}-${r.template}.html`, p.html);
      await q(`UPDATE email_log SET status='dev', payload_enc=NULL, sent_at=now() WHERE id=$1`, [id]);
      return;
    }
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST", signal: AbortSignal.timeout(10_000),
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json", "Idempotency-Key": id },
      body: JSON.stringify({ from: process.env.EMAIL_FROM ?? "Lootera <no-reply@lootera.shop>", reply_to: process.env.EMAIL_REPLY_TO, to: [p.to], subject: p.subject, html: p.html, text: p.text }),
    });
    const body = (await res.json().catch(() => ({}))) as { id?: string; name?: string };
    if (!res.ok) throw new Error(`Provider returned ${res.status} ${body.name ?? ""}`.trim());
    await q(`UPDATE email_log SET status='sent', provider_id=$2, payload_enc=NULL, error=NULL, sent_at=now() WHERE id=$1`, [id, body.id ?? null]);
  } catch (e) {
    await q(`UPDATE email_log SET error=$2, status = CASE WHEN attempts >= 5 THEN 'failed' ELSE 'queued' END, payload_enc = CASE WHEN attempts >= 5 THEN NULL ELSE payload_enc END WHERE id=$1`, [id, String((e as Error).message).slice(0, 300)]);
  }
}
export async function retryMail() {
  const due = await q<{ id: string }>(`SELECT id FROM email_log WHERE status='queued' AND next_attempt_at < now() ORDER BY created_at LIMIT 50`);
  for (const d of due) await attempt(d.id);
  return due.length;
}
