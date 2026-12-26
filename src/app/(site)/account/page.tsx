import Link from "@/components/link";
import { OrderList, ORDER_ROWS, type OrderRow } from "@/components/order-list";
import { Avatar, Empty, Section, Stat } from "@/components/ui";
import { one, q } from "@/server/db";
import { requireUser } from "@/server/session";
import { day, money } from "@/lib/format";
export const metadata = { title: "Account" };
export default async function Page() {
  const u = await requireUser(); const [s, rows] = await Promise.all([one<{ n: number; spent: number; act: number }>(`SELECT count(*) FILTER (WHERE paid_at IS NOT NULL) n, COALESCE(sum(total_cents-refunded_cents) FILTER (WHERE paid_at IS NOT NULL),0) spent, count(*) FILTER (WHERE status='delivered') act FROM orders WHERE buyer_id=$1`, [u.id]), q<OrderRow>(`${ORDER_ROWS("buyer")} AND o.paid_at IS NOT NULL ORDER BY o.created_at DESC LIMIT 5`, [u.id])]);
  return <><div className="mb-6 flex items-center gap-4"><Avatar name={u.username} file={u.avatar_file} className="size-16 text-2xl" /><div><h1 className="text-2xl font-semibold">{u.username}</h1><p className="text-soft">Member since {day(u.created_at)}</p></div></div>
    {!u.totp_enabled_at && <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-card bg-accent-dim px-5 py-4"><p>Add an authenticator app so a stolen password is not enough to get in.</p><Link href="/account/security" className="btn btn-primary btn-sm">Turn on two-factor</Link></div>}
    <div className="mb-5 grid gap-3 sm:grid-cols-3"><Stat label="Purchases" value={s!.n} href="/account/orders" /><Stat label="Spent" value={money(Number(s!.spent))} /><Stat label="Waiting for your confirmation" value={s!.act} href="/account/orders?status=delivered" /></div>
    <Section title="Recent orders" action={<Link href="/account/orders" className="btn btn-ghost btn-sm">All orders</Link>}>{rows.length ? <OrderList rows={rows} base="/account/orders" /> : <Empty title="No orders yet" action={<Link href="/browse" className="btn btn-primary">Browse the marketplace</Link>}>What you buy shows up here, with its delivery and chat.</Empty>}</Section></>;
}
