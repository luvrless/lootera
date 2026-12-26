import Link from "@/components/link";
import { notFound } from "next/navigation";
import { toggleBlock } from "@/app/actions/account";
import { Chat } from "@/components/chat";
import { Form } from "@/components/form";
import { Report } from "@/components/report";
import { PageHead } from "@/components/ui";
import { loadMessages } from "@/server/chat";
import { one } from "@/server/db";
import { requireUser } from "@/server/session";
export const metadata = { title: "Conversation" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const u = await requireUser(`/account/messages/${id}`); if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const c = await one<{ other: string; oid: string; number: number; title: string; mine: boolean; theirs: boolean; selling: boolean }>(`SELECT x.username other, x.id oid, o.number, o.snapshot->>'title' title, c.seller_id=$2 selling, EXISTS(SELECT 1 FROM user_blocks WHERE user_id=$2 AND blocked_id=x.id) mine, EXISTS(SELECT 1 FROM user_blocks WHERE user_id=x.id AND blocked_id=$2) theirs FROM conversations c JOIN orders o ON o.id=c.order_id JOIN users x ON x.id=CASE WHEN c.buyer_id=$2 THEN c.seller_id ELSE c.buyer_id END WHERE c.id=$1 AND (c.buyer_id=$2 OR c.seller_id=$2)`, [id, u.id]); if (!c) notFound();
  const m = await loadMessages(u.id, id);
  return <><PageHead crumbs={[["Messages", "/account/messages"], [c.other, ""]]} title={c.other} sub={<Link className="link" href={`${c.selling ? "/sell" : "/account"}/orders/${c.number}`}>#{c.number} {c.title}</Link>}><Report type="message" target={id} /><Form action={toggleBlock} submit={c.mine ? "Unblock" : "Block"} tone="ghost" size="sm" className=""><input type="hidden" name="user" value={c.oid} /></Form></PageHead><Chat id={id} initial={m.messages} peerRead={m.peerRead} disabled={c.mine ? "You blocked this member. Unblock them to write." : c.theirs ? "You cannot message this member." : !u.can_message ? "Messaging is restricted on your account. Contact support." : undefined} /><p className="mt-3 text-[13px] text-faint">Encrypted in storage. If a dispute is opened on this order, Lootera staff can read this chat.</p></>;
}
