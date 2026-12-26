import { one, q, tx, UserError } from "./db";
import { open, seal } from "./crypto";
import { limit } from "./guard";
import { notify } from "./notify";

type Conv = { id: string; order_id: string; buyer_id: string; seller_id: string; bot_state: Record<string, number> };
const ctx = (id: string) => `chat:${id}`;
export async function conversationFor(userId: string, id: string): Promise<Conv | null> {
  return one<Conv>(`SELECT * FROM conversations WHERE id=$1 AND (buyer_id=$2 OR seller_id=$2)`, [id, userId]);
}
async function insert(conv: Conv, senderId: string, kind: "user" | "bot" | "system", body: string, fileId?: string | null) {
  return tx(async (c) => {
    const m = (await one<{ id: number }>(`INSERT INTO messages (conversation_id, sender_id, body, kind, file_id) VALUES ($1,$2,$3,$4,$5) RETURNING id`, [conv.id, senderId, seal(body, ctx(conv.id)), kind, fileId ?? null], c))!;
    await q(`UPDATE conversations SET last_message_at=now() WHERE id=$1`, [conv.id], c);
    return m.id;
  });
}
export async function postSystem(orderId: string, body: string) {
  const c = await one<Conv>(`SELECT * FROM conversations WHERE order_id=$1`, [orderId]);
  if (c) await insert(c, c.seller_id, "system", body);
}
export async function sendMessage(user: { id: string; username: string; can_message: boolean }, convId: string, body: string, fileId?: string | null) {
  const text = body.trim();
  if (!text && !fileId) throw new UserError("Write a message first.");
  if (text.length > 4000) throw new UserError("Messages can be up to 4,000 characters.");
  if (!user.can_message) throw new UserError("Messaging is restricted on your account. Contact support.");
  const c = await conversationFor(user.id, convId);
  if (!c) throw new UserError("Conversation not found.");
  const other = c.buyer_id === user.id ? c.seller_id : c.buyer_id;
  if (await one(`SELECT 1 FROM user_blocks WHERE (user_id=$1 AND blocked_id=$2) OR (user_id=$2 AND blocked_id=$1)`, [user.id, other])) throw new UserError("You cannot message this member.");
  await limit(`msg:${user.id}`, 40, 60);
  if (fileId && !(await one(`SELECT 1 FROM files WHERE id=$1 AND owner_id=$2 AND scope='conversation' AND scope_id=$3`, [fileId, user.id, convId]))) throw new UserError("That attachment is not available.");
  await insert(c, user.id, "user", text, fileId);
  await q(`UPDATE conversation_reads SET typing_until=NULL WHERE conversation_id=$1 AND user_id=$2`, [convId, user.id]);
  // One nudge per unread stretch, not one per message.
  const pending = await one(`SELECT 1 FROM notifications WHERE user_id=$1 AND kind='messages' AND href=$2 AND read_at IS NULL`, [other, `/account/messages/${convId}`]);
  if (!pending) await notify(other, "messages", `New message from ${user.username}`, "Open the conversation to read it.", `/account/messages/${convId}`, { template: "message", content: { subject: `New message from ${user.username}`, heading: "You have a new message", intro: `${user.username} sent you a message about an order.`, button: { label: "Read and reply", href: `/account/messages/${convId}` }, note: "Keep payments and delivery on Lootera. We cannot protect deals made elsewhere." } });
  if (user.id === c.buyer_id) await runBot(c.order_id, "message", text).catch(() => {});
}
export async function loadMessages(userId: string, convId: string, after = 0, asStaff = false) {
  const c = asStaff ? await one<Conv>(`SELECT * FROM conversations WHERE id=$1`, [convId]) : await conversationFor(userId, convId);
  if (!c) throw new UserError("Conversation not found.");
  const rows = await q<{ id: number; sender_id: string; body: string; kind: string; file_id: string | null; mime: string | null; created_at: Date }>(
    `SELECT * FROM (SELECT m.id, m.sender_id, m.body, m.kind, m.file_id, f.mime, m.created_at FROM messages m LEFT JOIN files f ON f.id=m.file_id WHERE m.conversation_id=$1 AND m.id > $2 ORDER BY m.id DESC LIMIT 100) x ORDER BY id`, [convId, after]);
  const other = c.buyer_id === userId ? c.seller_id : c.buyer_id;
  if (!asStaff) {
    const last = rows.at(-1)?.id ?? after;
    await q(`INSERT INTO conversation_reads (conversation_id, user_id, last_read_id) VALUES ($1,$2,$3) ON CONFLICT (conversation_id, user_id) DO UPDATE SET last_read_id = GREATEST(conversation_reads.last_read_id, $3)`, [convId, userId, last]);
    await q(`UPDATE notifications SET read_at=now() WHERE user_id=$1 AND read_at IS NULL AND href=$2`, [userId, `/account/messages/${convId}`]);
  }
  const peer = await one<{ last_read_id: number; typing: boolean }>(`SELECT last_read_id, COALESCE(typing_until > now(), false) typing FROM conversation_reads WHERE conversation_id=$1 AND user_id=$2`, [convId, other]);
  return {
    messages: rows.map((m) => ({ id: m.id, mine: m.kind === "user" && m.sender_id === userId, from: m.sender_id, kind: m.kind, body: open(m.body, ctx(convId)), file: m.file_id ? { id: m.file_id, mime: m.mime! } : null, at: m.created_at })),
    peerRead: peer?.last_read_id ?? 0, peerTyping: peer?.typing ?? false,
  };
}
export async function setTyping(userId: string, convId: string) {
  if (await conversationFor(userId, convId)) await q(`INSERT INTO conversation_reads (conversation_id, user_id, typing_until) VALUES ($1,$2, now() + interval '6 seconds') ON CONFLICT (conversation_id, user_id) DO UPDATE SET typing_until = now() + interval '6 seconds'`, [convId, userId]);
}

/* Seller bot: declarative rules only. It can send text into its own seller's chats and nothing else. */
export type BotRule = { id: string; trigger: "order_paid" | "order_delivered" | "message"; keywords: string[]; reply: string; once: boolean };
export function pickRules(rules: BotRule[], event: BotRule["trigger"], text: string, fired: Record<string, number>) {
  const words = ` ${text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ")} `;
  const hits = rules.filter((r) => r.trigger === event && !(r.once && fired[r.id]) && (event !== "message" || r.keywords.some((k) => k && words.includes(` ${k.toLowerCase().trim()} `))));
  return event === "message" ? hits.slice(0, 1) : hits;
}
export async function runBot(orderId: string, event: BotRule["trigger"], text = "") {
  const c = await one<Conv & { rules: BotRule[]; username: string; seller: string; title: string; number: number }>(
    `SELECT c.*, b.rules, bu.username, su.username seller, o.snapshot->>'title' title, o.number FROM conversations c JOIN seller_bots b ON b.seller_id=c.seller_id AND b.enabled JOIN users bu ON bu.id=c.buyer_id JOIN users su ON su.id=c.seller_id JOIN orders o ON o.id=c.order_id WHERE c.order_id=$1`, [orderId]);
  if (!c) return;
  for (const r of pickRules(c.rules, event, text, c.bot_state)) {
    const vars: Record<string, string> = { buyer: c.username, seller: c.seller, product: c.title, order: `#${c.number}` };
    await insert(c, c.seller_id, "bot", r.reply.replace(/\{(\w+)\}/g, (m, k) => vars[k] ?? m).slice(0, 2000));
    await q(`UPDATE conversations SET bot_state = bot_state || jsonb_build_object($2::text, COALESCE((bot_state->>$2)::int, 0) + 1) WHERE id=$1`, [c.id, r.id]);
  }
}
