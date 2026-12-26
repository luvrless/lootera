import { Tabs } from "@/components/menu";
import { OrderList, ORDER_ROWS, type OrderRow } from "@/components/order-list";
import { Empty, PageHead } from "@/components/ui";
import { q } from "@/server/db";
import { requireSeller } from "@/server/session";
export const metadata = { title: "Sales" };
const T: [string, string][] = [["", "All"], ["pending_payment", "Check payment"], ["paid", "To deliver"], ["delivered", "Delivered"], ["disputed", "Disputed"], ["completed", "Completed"], ["refunded", "Refunded"]];
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) { const u = await requireSeller(), st = (await searchParams).status ?? "", ok = T.some(([k]) => k === st) ? st : ""; const rows = await q<OrderRow>(`${ORDER_ROWS("seller")} AND ${ok ? "o.status=$2 AND (o.paid_at IS NOT NULL OR o.pay_via='direct')" : "(o.paid_at IS NOT NULL OR o.pay_via='direct') AND $2=''"} ORDER BY (o.status='paid' OR (o.status='pending_payment' AND o.buyer_paid_at IS NOT NULL)) DESC, o.created_at DESC LIMIT 200`, [u.id, ok]); return <><PageHead title="Orders" sub="Amounts show what you earn." /><Tabs base="/sell/orders" value={ok} items={T} /><div className="card overflow-hidden">{rows.length ? <OrderList rows={rows} base="/sell/orders" /> : <Empty title={ok ? "Nothing with this status" : "No sales yet"}>Orders appear here, and we email you each time.</Empty>}</div></>; }
