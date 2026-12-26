import Link from "@/components/link";
import { emailPayments } from "@/app/actions/account";
import { Form } from "@/components/form";
import { Tabs } from "@/components/menu";
import { OrderList, ORDER_ROWS, type OrderRow } from "@/components/order-list";
import { Empty, PageHead } from "@/components/ui";
import { q } from "@/server/db";
import { requireUser } from "@/server/session";
export const metadata = { title: "Orders" };
const T: [string, string][] = [["", "All"], ["pending_payment", "To pay"], ["paid", "Awaiting delivery"], ["delivered", "To confirm"], ["completed", "Completed"], ["disputed", "Disputed"], ["refunded", "Refunded"]];
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const u = await requireUser("/account/orders"), st = (await searchParams).status ?? "", ok = T.some(([k]) => k === st) ? st : ""; const rows = await q<OrderRow>(`${ORDER_ROWS("buyer")} AND ${ok ? "o.status=$2 AND (o.paid_at IS NOT NULL OR o.pay_via='direct')" : "(o.paid_at IS NOT NULL OR o.pay_via='direct') AND $2=''"} ORDER BY o.created_at DESC LIMIT 200`, [u.id, ok]);
  return <><PageHead title="Orders"><Form action={emailPayments} submit="Email payment history" tone="plain" size="sm" className="" /></PageHead><Tabs base="/account/orders" value={ok} items={T} /><div className="card overflow-hidden">{rows.length ? <OrderList rows={rows} base="/account/orders" /> : <Empty title={ok ? "Nothing with this status" : "No orders yet"} action={<Link href="/browse" className="btn btn-primary">Browse</Link>} />}</div></>;
}
