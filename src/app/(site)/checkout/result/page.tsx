import Link from "@/components/link";
import { CircleCheck, LoaderCircle, CircleX } from "lucide-react";
import { Refresher } from "@/components/refresher";
import { Section, Status } from "@/components/ui";
import { one, q } from "@/server/db";
import { settleCheckout } from "@/server/orders";
import { requireUser } from "@/server/session";
import { stripe } from "@/server/stripe";
import { money } from "@/lib/format";
export const metadata = { title: "Order status" };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const id = (await searchParams).id ?? ""; const u = await requireUser(`/checkout/result?id=${encodeURIComponent(id)}`);
  const get = () => (/^[0-9a-f-]{36}$/i.test(id) ? one<{ status: string; stripe_session_id: string | null; total_cents: number; currency: string }>(`SELECT * FROM checkouts WHERE id=$1 AND buyer_id=$2`, [id, u.id]) : null);
  let c = await get();
  // The webhook normally wins. If it is late, ask Stripe directly; the page itself is never treated as proof of payment.
  if (c?.status === "open" && c.stripe_session_id) { try { await settleCheckout(await stripe().checkout.sessions.retrieve(c.stripe_session_id)); c = await get(); } catch (e) { console.error("[result]", (e as Error).message); } }
  if (!c) return <div className="wrap py-20 text-center"><h1 className="text-2xl font-semibold">We could not find that checkout</h1><Link className="btn btn-primary mt-5" href="/account/orders">View your orders</Link></div>;
  const orders = await q<{ number: number; title: string; status: string; total_cents: number }>(`SELECT number, snapshot->>'title' title, status, total_cents FROM orders WHERE checkout_id=$1 ORDER BY number`, [id]); const ok = c.status === "paid", wait = c.status === "open";
  return <div className="wrap max-w-2xl py-14"><div className="mb-8 text-center">{ok ? <CircleCheck className="mx-auto size-12 text-good" /> : wait ? <LoaderCircle className="mx-auto size-12 animate-spin text-accent" /> : <CircleX className="mx-auto size-12 text-faint" />}<h1 className="mt-4 text-3xl font-bold">{ok ? "Payment confirmed" : wait ? "Waiting for your bank" : "This checkout was not completed"}</h1><p className="mt-2 text-soft">{ok ? "We emailed your receipt. Your payment is held until you confirm each delivery." : wait ? "This page updates by itself. You can also close it, and we will email you." : "Nothing was charged. If your bank shows a pending amount, it will drop off."}</p>{wait && <Refresher ms={4000} />}</div><Section title="Orders"><ul className="divide-y divide-line">{orders.map((o) => <li key={o.number}><Link href={ok ? `/account/orders/${o.number}` : "/account/orders"} className="flex items-center justify-between gap-4 px-5 py-4 hover:bg-raised"><span className="min-w-0"><span className="block truncate font-medium">{o.title}</span><span className="num text-sm text-faint">#{o.number}, {money(o.total_cents, c.currency)}</span></span><Status s={o.status} /></Link></li>)}</ul></Section></div>;
}
