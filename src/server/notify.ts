import { one, q } from "./db";
import { sendMail, type Mail } from "./email";
type Kind = "orders" | "messages" | "reviews" | "security" | "account";
/** In-app notification, plus an email when one is given. Security and account mail cannot be switched off. */
export async function notify(userId: string, kind: Kind, title: string, body: string, href: string, mail?: { template: string; content: Mail; dedupe?: string }) {
  await q(`INSERT INTO notifications (user_id, kind, title, body, href) VALUES ($1,$2,$3,$4,$5)`, [userId, kind, title, body, href]);
  if (!mail) return;
  const u = await one<{ email: string; notify: Record<string, boolean> }>(`SELECT email, notify FROM users WHERE id=$1 AND status <> 'deleted'`, [userId]);
  if (!u) return;
  if (!["security", "account"].includes(kind) && u.notify[kind] === false) return;
  await sendMail(u.email, mail.template, mail.content, { userId, dedupe: mail.dedupe });
}
