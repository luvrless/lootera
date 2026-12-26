import Link from "@/components/link";
import { MessageSquare } from "lucide-react";
import { Avatar, Empty, PageHead } from "@/components/ui";
import { q } from "@/server/db";
import { requireUser } from "@/server/session";
import { ago } from "@/lib/format";
export const metadata = { title: "Messages" };
export default async function Page() {
  const u = await requireUser("/account/messages"); const rows = await q<{ id: string; other: string; avatar: string | null; title: string; number: number; at: Date; unread: number; selling: boolean }>(`SELECT c.id, x.username other, x.avatar_file avatar, o.snapshot->>'title' title, o.number, c.last_message_at at, c.seller_id=$1 selling, (SELECT count(*) FROM messages m WHERE m.conversation_id=c.id AND m.id>COALESCE(r.last_read_id,0) AND NOT (m.kind='user' AND m.sender_id=$1)) unread FROM conversations c JOIN users x ON x.id=CASE WHEN c.buyer_id=$1 THEN c.seller_id ELSE c.buyer_id END JOIN orders o ON o.id=c.order_id LEFT JOIN conversation_reads r ON r.conversation_id=c.id AND r.user_id=$1 WHERE c.buyer_id=$1 OR c.seller_id=$1 ORDER BY c.last_message_at DESC LIMIT 200`, [u.id]);
  return <><PageHead title="Messages" /><div className="card overflow-hidden">{rows.length ? <ul className="divide-y divide-line">{rows.map((r) => <li key={r.id}><Link href={`/account/messages/${r.id}`} className="flex items-center gap-4 px-4 py-3.5 hover:bg-raised"><Avatar name={r.other} file={r.avatar} className="size-11" /><span className="min-w-0 flex-1"><span className="flex items-baseline gap-2"><span className="font-semibold">{r.other}</span><span className="text-[13px] text-faint">{r.selling ? "Buyer" : "Seller"}</span></span><span className="block truncate text-sm text-soft">{r.title}, #{r.number}</span></span><span className="text-right"><span className="block text-[13px] text-faint">{ago(r.at)}</span>{r.unread > 0 && <span className="num mt-1 inline-block rounded-md bg-accent px-1.5 text-xs leading-5 font-semibold text-accent-ink">{r.unread}</span>}</span></Link></li>)}</ul> : <Empty icon={<MessageSquare />} title="No conversations yet">A private chat opens with every order.</Empty>}</div></>;
}
