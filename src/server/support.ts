import { one, q, tx, UserError } from "./db";
import { open, seal, token } from "./crypto";
import { sendMail } from "./email";
import { audit, limit } from "./guard";
import { notify } from "./notify";
import { dateTime } from "../lib/format";
export const TICKET_CATEGORIES = { order: "An order", payment: "A payment or refund", selling: "Selling", account: "My account", safety: "Safety or fraud", other: "Something else" } as const;
export const TICKET_STATUS = ["open", "awaiting_response", "in_progress", "escalated", "resolved"] as const;
export const PRIORITIES = ["low", "normal", "high", "urgent"] as const;
export type Ticket = { id: string; number: number; token: string; user_id: string; subject: string; category: string; priority: string; status: string; assigned_to: string | null; created_at: Date; updated_at: Date; closed_at: Date; username: string; email: string; assignee: string | null };
const ctx = (id: string) => `ticket:${id}`;
const SELECT = `SELECT t.*, u.username, u.email, a.username assignee FROM support_tickets t JOIN users u ON u.id=t.user_id LEFT JOIN users a ON a.id=t.assigned_to`;
export async function createTicket(user: { id: string }, subject: string, category: string, body: string) {
  if (subject.length < 4 || subject.length > 140) throw new UserError("Give your request a short subject.");
  if (!(category in TICKET_CATEGORIES)) throw new UserError("Choose a topic.");
  if (body.length < 10 || body.length > 8000) throw new UserError("Describe the problem in 10 to 8,000 characters.");
  await limit(`ticket:${user.id}`, 6, 3600);
  const t = await tx(async (c) => {
    const t = (await one<{ id: string; token: string; number: number }>(`INSERT INTO support_tickets (token,user_id,subject,category,priority) VALUES ($1,$2,$3,$4,$5) RETURNING id, token, number`, [token(24), user.id, subject, category, category === "safety" || category === "payment" ? "high" : "normal"], c))!;
    await q(`INSERT INTO support_messages (ticket_id,author_id,body_enc) VALUES ($1,$2,$3)`, [t.id, user.id, seal(body, ctx(t.id))], c); return t;
  });
  await notify(user.id, "account", "Support request received", `Ticket #${t.number}: ${subject}`, `/support/${t.token}`, { template: "ticket_opened", content: { subject: `We got your request, ticket #${t.number}`, heading: "Your request is with our team", intro: `Subject: ${subject}. We will email you when someone replies.`, button: { label: "Open conversation", href: `/support/${t.token}` } } });
  return t;
}
/** The unguessable link is not enough on its own: the viewer must also own the ticket. */
export async function ticketFor(userId: string, tok: string) { return one<Ticket>(`${SELECT} WHERE t.token=$1 AND t.user_id=$2`, [tok, userId]); }
export const ticketById = (id: string) => one<Ticket>(`${SELECT} WHERE t.id=$1`, [id]);
export async function ticketMessages(id: string, staff: boolean) {
  const r = await q<{ id: number; staff: boolean; internal: boolean; body_enc: string; created_at: Date; username: string }>(`SELECT m.id, m.staff, m.internal, m.body_enc, m.created_at, u.username FROM support_messages m JOIN users u ON u.id=m.author_id WHERE ticket_id=$1 AND ($2 OR NOT internal) ORDER BY m.id`, [id, staff]);
  return r.map(({ body_enc, ...m }) => ({ ...m, body: open(body_enc, ctx(id)) }));
}
export async function memberReply(user: { id: string }, tok: string, body: string) {
  const t = await ticketFor(user.id, tok); if (!t || t.status === "closed") throw new UserError("This conversation is closed.");
  if (!body || body.length > 8000) throw new UserError("Write a message of up to 8,000 characters."); await limit(`ticket-msg:${user.id}`, 30, 600);
  await q(`INSERT INTO support_messages (ticket_id,author_id,body_enc) VALUES ($1,$2,$3)`, [t.id, user.id, seal(body, ctx(t.id))]);
  await q(`UPDATE support_tickets SET status=CASE WHEN status='escalated' THEN status ELSE 'open' END, updated_at=now() WHERE id=$1`, [t.id]);
  if (t.assigned_to) await notify(t.assigned_to, "account", `Reply on ticket #${t.number}`, t.subject, `/admin/support/${t.id}`);
}
export async function staffReply(staff: { id: string; role: string }, id: string, body: string, internal: boolean) {
  const t = await ticketById(id); if (!t || t.status === "closed") throw new UserError("This ticket is closed.");
  if (!body || body.length > 8000) throw new UserError("Write a message first.");
  await q(`INSERT INTO support_messages (ticket_id,author_id,staff,internal,body_enc) VALUES ($1,$2,true,$3,$4)`, [id, staff.id, internal, seal(body, ctx(id))]);
  await q(`UPDATE support_tickets SET assigned_to=COALESCE(assigned_to,$2), status=CASE WHEN $3 THEN status ELSE 'awaiting_response' END, updated_at=now() WHERE id=$1`, [id, staff.id, internal]);
  if (!internal) await notify(t.user_id, "account", `Support replied to ticket #${t.number}`, t.subject, `/support/${t.token}`, { template: "ticket_reply", content: { subject: `Reply to your request, ticket #${t.number}`, heading: "Support replied", intro: `There is a new answer to "${t.subject}".`, button: { label: "Read and reply", href: `/support/${t.token}` }, note: "Staff never ask for your password or codes." } });
}
export async function updateTicket(staff: { id: string; role: string }, id: string, p: { status?: string; priority?: string; assignee?: string | null }) {
  if (p.status && !TICKET_STATUS.includes(p.status as "open")) throw new UserError("Unknown status."); if (p.priority && !PRIORITIES.includes(p.priority as "low")) throw new UserError("Unknown priority.");
  if (p.assignee && !(await one(`SELECT 1 FROM users u LEFT JOIN staff_roles r ON r.id=u.staff_role_id WHERE u.id=$1 AND u.status='active' AND (u.role='founder' OR 'support.manage'=ANY(r.permissions))`, [p.assignee]))) throw new UserError("That person cannot work on support.");
  if (!(await one(`UPDATE support_tickets SET status=COALESCE($2,status), priority=COALESCE($3,priority), assigned_to=CASE WHEN $4 THEN $5::uuid ELSE assigned_to END, updated_at=now() WHERE id=$1 AND status<>'closed' RETURNING id`, [id, p.status ?? null, p.priority ?? null, p.assignee !== undefined, p.assignee ?? null]))) throw new UserError("This ticket is closed.");
  await audit(staff, "ticket.updated", ["ticket", id], p);
}
/** Sends the member a transcript, then erases the conversation. The mail queue holds it encrypted until it is delivered. */
export async function closeTicket(by: { id: string; role: string }, id: string) {
  const t = await ticketById(id); if (!t || t.status === "closed") throw new UserError("This ticket is already closed.");
  const ms = await ticketMessages(id, false);
  if (!(await one(`UPDATE support_tickets SET status='closed', closed_at=now(), updated_at=now() WHERE id=$1 AND status<>'closed' RETURNING id`, [id]))) throw new UserError("This ticket is already closed.");
  await sendMail(t.email, "ticket_transcript", { subject: `Transcript of ticket #${t.number}`, heading: "Your request is closed", intro: `Here is the full conversation about "${t.subject}". We have deleted our copy.`, quote: ms.map((m) => `${m.staff ? "Lootera support" : t.username}, ${dateTime(m.created_at)}\n${m.body}`).join("\n\n"), button: { label: "Open a new request", href: "/support" } }, { userId: t.user_id, dedupe: `transcript:${id}` });
  if (!(await one(`SELECT 1 FROM email_log WHERE dedupe_key=$1`, [`transcript:${id}`]))) throw new Error("transcript was not queued");
  await tx(async (c) => { await q(`DELETE FROM support_messages WHERE ticket_id=$1`, [id], c); await q(`DELETE FROM files WHERE scope='ticket' AND scope_id=$1`, [id], c); await audit(by, "ticket.closed", ["ticket", id], { number: t.number }, c); });
}
