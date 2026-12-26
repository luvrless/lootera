import Link from "@/components/link";
import { connect } from "@/app/actions/seller";
import { Form } from "@/components/form";
import { Empty, PageHead, Pill, Section, Stat, Status } from "@/components/ui";
import { day, money } from "@/lib/format";
import { one, q } from "@/server/db";
import { syncAccount } from "@/server/orders";
import { sellerOverview } from "@/server/sellers";
import { requireSeller } from "@/server/session";
import { paymentsReady, stripe } from "@/server/stripe";
export const metadata = { title: "Payouts" };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const u = await requireSeller(); type SP = { stripe_account_id: string | null; payouts_enabled: boolean; stripe_requirements: string[] }; const get = () => one<SP>(`SELECT stripe_account_id, payouts_enabled, stripe_requirements FROM seller_profiles WHERE user_id=$1`, [u.id]); let sp = (await get())!;
  if (((await searchParams).returned || !sp.payouts_enabled) && sp.stripe_account_id && paymentsReady()) { try { await syncAccount(await stripe().accounts.retrieve(sp.stripe_account_id)); sp = (await get())!; } catch (e) { console.error("[payouts]", (e as Error).message); } }
  const { k } = await sellerOverview(u.id, 30); const rows = await q<{ number: number; title: string; amount: number; currency: string; release_state: string; completed_at: Date }>(`SELECT number, snapshot->>'title' title, seller_earnings_cents-seller_refunded_cents amount, currency, release_state, completed_at FROM orders WHERE seller_id=$1 AND status='completed' ORDER BY completed_at DESC LIMIT 100`, [u.id]);
  return <><PageHead title="Payouts" /><div className="card mb-5 p-5"><div className="flex flex-wrap items-center justify-between gap-4"><div><p className="flex items-center gap-2 font-semibold">Payout account {sp.payouts_enabled ? <Pill tone="good">Ready</Pill> : sp.stripe_account_id ? <Pill tone="warn">Needs details</Pill> : <Pill>Not connected</Pill>}</p><p className="mt-1 max-w-[60ch] text-sm text-soft">{sp.payouts_enabled ? "Stripe pays your bank from here on its own schedule." : "Stripe checks your identity and bank account on its own secure page. Your earnings wait until this is done."}</p>{sp.stripe_requirements.length > 0 && <p className="mt-2 text-sm text-warn">Stripe still needs {sp.stripe_requirements.length} {sp.stripe_requirements.length === 1 ? "detail" : "details"} from you.</p>}</div>{paymentsReady() ? <Form action={connect} submit={sp.stripe_account_id ? "Continue on Stripe" : "Connect with Stripe"} tone={sp.payouts_enabled ? "plain" : "primary"} className="" /> : <p className="text-sm text-warn">Payouts open once payments are switched on.</p>}</div></div>
    <div className="mb-5 grid gap-3 sm:grid-cols-3"><Stat label="Held until buyers confirm" value={money(k.waiting)} /><Stat label="Cleared, not sent" value={money(k.cleared)} /><Stat label="Sent to Stripe" value={money(k.sent)} /></div>
    <Section title="Earnings by order">{rows.length ? <div className="overflow-x-auto"><table className="tbl num"><thead><tr><th>Order</th><th>Completed</th><th>Status</th><th className="text-right">Amount</th></tr></thead><tbody>{rows.map((r) => <tr key={r.number}><td><Link className="hover:underline" href={`/sell/orders/${r.number}`}>#{r.number} {r.title}</Link></td><td className="whitespace-nowrap">{day(r.completed_at)}</td><td><Status s={r.release_state} label={r.release_state === "transferred" ? "Sent" : r.release_state === "eligible" ? "Cleared" : r.release_state === "failed" ? "Retrying" : undefined} /></td><td className="text-right font-medium">{money(r.amount, r.currency)}</td></tr>)}</tbody></table></div> : <Empty title="No completed orders yet" />}</Section></>;
}
