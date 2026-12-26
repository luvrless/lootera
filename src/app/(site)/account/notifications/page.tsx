import Link from "@/components/link";
import { markRead, saveNotify } from "@/app/actions/account";
import { Form } from "@/components/form";
import { Empty, PageHead, Section } from "@/components/ui";
import { q } from "@/server/db";
import { requireUser } from "@/server/session";
import { ago } from "@/lib/format";
export const metadata = { title: "Notifications" };
export default async function Page() {
  const u = await requireUser("/account/notifications"); const rows = await q<{ id: number; title: string; body: string; href: string | null; read_at: Date | null; created_at: Date }>(`SELECT * FROM notifications WHERE user_id=$1 ORDER BY id DESC LIMIT 60`, [u.id]);
  return <><PageHead title="Notifications">{rows.some((r) => !r.read_at) && <Form action={markRead} submit="Mark all as read" tone="plain" size="sm" className="" />}</PageHead><div className="card overflow-hidden">{rows.length ? <ul className="divide-y divide-line">{rows.map((r) => <li key={r.id}><Link href={r.href ?? "#"} className="flex gap-3 px-4 py-3.5 hover:bg-raised"><span className={`mt-2 size-2 shrink-0 rounded-full ${r.read_at ? "bg-transparent" : "bg-accent"}`}>{!r.read_at && <span className="sr-only">Unread</span>}</span><span className="min-w-0 flex-1"><span className="block font-medium">{r.title}</span><span className="block text-sm text-soft">{r.body}</span></span><span className="shrink-0 text-[13px] text-faint">{ago(r.created_at)}</span></Link></li>)}</ul> : <Empty title="Nothing yet">Orders, messages and account changes appear here.</Empty>}</div>
    <Section title="Email me about" className="mt-6"><div className="p-5"><Form action={saveNotify} submit="Save preferences" tone="plain">{[["messages", "New messages"], ["orders", "Order updates and receipts sent by sellers"], ["reviews", "New reviews on my store"]].map(([k, l]) => <label key={k} className="flex items-center gap-3"><input type="checkbox" name={k} defaultChecked={u.notify[k] !== false} className="size-4 accent-accent" />{l}</label>)}<p className="text-[13px] text-faint">Security alerts, payment receipts and dispute updates are always sent.</p></Form></div></Section></>;
}
