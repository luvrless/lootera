import Link from "@/components/link";
import { Table } from "@/components/admin";
import { Tabs } from "@/components/order-list";
import { Empty, PageHead, Status } from "@/components/ui";
import { ago, money } from "@/lib/format";
import { q } from "@/server/db";
import { DISPUTE_REASONS } from "@/server/orders";
import { requireStaff } from "@/server/session";
export const metadata = { title: "Disputes" };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) { await requireStaff("disputes.resolve"); const s = (await searchParams).status === "closed" ? "closed" : ""; const rows = await q<{ id: string; status: string; category: string; created_at: Date; number: number; title: string; total_cents: number; currency: string; buyer: string; seller: string }>(`SELECT d.id,d.status,d.category,d.created_at,o.number,o.snapshot->>'title' title,o.total_cents,o.currency,b.username buyer,s.username seller FROM disputes d JOIN orders o ON o.id=d.order_id JOIN users b ON b.id=o.buyer_id JOIN users s ON s.id=o.seller_id WHERE (d.status LIKE 'resolved%')=$1 ORDER BY d.created_at ${s ? "DESC" : ""} LIMIT 200`, [!!s]); return <><PageHead title="Disputes" /><Tabs base="/admin/disputes" value={s} items={[["", "Open"], ["closed", "Decided"]]} /><div className="card overflow-hidden">{rows.length ? <Table head={["Order", "Reason", "Buyer", "Seller", "Status", "Opened", "Amount"]} right={[6]}>{rows.map((d) => <tr key={d.id}><td><Link className="font-medium hover:underline" href={`/admin/disputes/${d.id}`}>#{d.number} {d.title}</Link></td><td>{DISPUTE_REASONS[d.category as "other"] ?? "Bank chargeback"}</td><td>{d.buyer}</td><td>{d.seller}</td><td><Status s={d.status} /></td><td className="whitespace-nowrap">{ago(d.created_at)}</td><td className="text-right">{money(d.total_cents, d.currency)}</td></tr>)}</Table> : <Empty title={s ? "Nothing decided yet" : "No open disputes"} />}</div></>; }
