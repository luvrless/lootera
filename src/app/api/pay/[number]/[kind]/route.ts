import { payLink } from "@/lib/pay";
import { one } from "@/server/db";
import { orderPayTo } from "@/server/direct";
import type { Order } from "@/server/orders";
import { currentUser } from "@/server/session";
export const dynamic = "force-dynamic";
/** Sends the buyer of an unpaid order to the seller's payment page. The seller's payment name never appears in our pages. */
export async function GET(_: Request, { params }: { params: Promise<{ number: string; kind: string }> }) {
  const { number, kind } = await params, u = await currentUser(), n = Number(number);
  const o = u && Number.isSafeInteger(n) ? await one<Order>(`SELECT * FROM orders WHERE number=$1 AND buyer_id=$2 AND pay_via='direct' AND status='pending_payment' AND buyer_paid_at IS NULL`, [n, u.id]) : null;
  const m = o && orderPayTo(o).find((x) => x.kind === kind);
  if (!m) return new Response("This payment link is not available. Open your order to continue.", { status: 404 });
  return new Response(null, { status: 303, headers: { Location: payLink(m, o.total_cents, o.currency), "Referrer-Policy": "no-referrer", "Cache-Control": "no-store" } });
}
