import Link from "@/components/link";
import { saveStore } from "@/app/actions/seller";
import { Trend } from "@/components/chart";
import { Form } from "@/components/form";
import { Empty, Field, PageHead, Section, Stat } from "@/components/ui";
import { money, num } from "@/lib/format";
import { one } from "@/server/db";
import { payMode } from "@/server/paymode";
import { sellerOverview } from "@/server/sellers";
import { requireSeller } from "@/server/session";
export const metadata = { title: "Seller dashboard" };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const u = await requireSeller(); const days = [7, 30, 90].includes(Number((await searchParams).days)) ? Number((await searchParams).days) : 30; const [{ k, sales, orders, top }, sp] = await Promise.all([sellerOverview(u.id, days), one<{ payouts_enabled: boolean; tagline: string; payable: boolean }>(`SELECT payouts_enabled, tagline, pay_methods_enc IS NOT NULL payable FROM seller_profiles WHERE user_id=$1`, [u.id])]); const direct = (await payMode()) === "direct";
  return <><PageHead title="Dashboard"><div className="flex gap-1" role="group" aria-label="Period">{[7, 30, 90].map((d) => <Link key={d} href={`?days=${d}`} aria-current={d === days ? "page" : undefined} className={`btn btn-sm ${d === days ? "btn-primary" : "btn-plain"}`}>{d} days</Link>)}</div><Link className="btn btn-ghost btn-sm" href={`/seller/${u.username}`}>View your store</Link><Link href="/sell/listings/new" className="btn btn-primary btn-sm">New listing</Link></PageHead>
    {(direct ? !sp!.payable : !sp!.payouts_enabled) && <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-card bg-warn-dim px-5 py-4 text-warn"><p>{direct ? "Add your payment details. Buyers cannot order from you until you do." : "Connect a payout account so your earnings can be sent to you."}</p><Link href="/sell/payouts" className="btn btn-primary btn-sm">{direct ? "Add payment details" : "Set up payouts"}</Link></div>}
    <div className="mb-4 grid grid-cols-2 gap-3 xl:grid-cols-4"><Stat label="To deliver" value={num(k.todo)} sub={k.disputes ? `${k.disputes} in dispute` : "No disputes"} href="/sell/orders?status=paid" /><Stat label="Held until confirmed" value={money(k.waiting)} /><Stat label="Cleared for payout" value={money(k.cleared)} href="/sell/payouts" /><Stat label="Sent to you" value={money(k.sent)} href="/sell/payouts" /></div>
    <div className="grid gap-4 xl:grid-cols-2"><Trend title={`Earnings, last ${days} days`} data={sales} unit="money" /><Trend title={`Orders, last ${days} days`} data={orders} /></div>
    <div className="mt-4 grid items-start gap-4 xl:grid-cols-[1.5fr_1fr]"><Section title="Best listings">{top.length ? <div className="overflow-x-auto"><table className="tbl num"><thead><tr><th>Listing</th><th className="text-right">Sold</th><th className="text-right">Views</th><th className="text-right">Stock</th></tr></thead><tbody>{top.map((t) => <tr key={t.id}><td><Link className="hover:underline" href={`/sell/listings/${t.id}`}>{t.title}</Link></td><td className="text-right">{num(t.sold_count)}</td><td className="text-right">{num(t.views)}</td><td className={`text-right ${t.stock < 3 ? "text-warn" : ""}`}>{num(t.stock)}</td></tr>)}</tbody></table></div> : <Empty title="No live listings" action={<Link href="/sell/listings/new" className="btn btn-primary">Create your first listing</Link>} />}</Section><Section title="Store line"><div className="p-5"><Form action={saveStore} submit="Save" tone="plain"><Field label="One line under your store name"><input name="tagline" defaultValue={sp!.tagline} maxLength={120} className="field" /></Field></Form></div></Section></div></>;
}
