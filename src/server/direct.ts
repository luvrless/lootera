import { one, q, tx, UserError } from "./db";
import { open, seal } from "./crypto";
import { audit, limit } from "./guard";
import { notify } from "./notify";
import { settings } from "./settings";
import { payMode } from "./paymode";
import { complete, deliveredMail, lockOrder, markDelivered, move, reserveCheckout, restock, type Order } from "./orders";
import { money, minutesLabel } from "../lib/format";
import { PAY_LABEL, parsePayMethods, type PayKind, type PayMethod } from "../lib/pay";
import { postSystem, runBot } from "./chat";

/* Seller details ------------------------------------------------------------------ */
const unpack = (enc: string | null, context: string): PayMethod[] => (enc ? (JSON.parse(open(enc, context)) as PayMethod[]).filter((m) => m.kind in PAY_LABEL).map(({ kind, value }) => ({ kind, value })) : []);
export async function sellerPayMethods(sellerId: string) {
  return unpack((await one<{ e: string | null }>(`SELECT pay_methods_enc e FROM seller_profiles WHERE user_id=$1`, [sellerId]))?.e ?? null, `pay:${sellerId}`);
}
/** The caller checks the password first: whoever changes these receives the money. */
export async function savePayMethods(seller: { id: string; role: string }, input: Parameters<typeof parsePayMethods>[0]) {
  await limit(`paymethods:${seller.id}`, 10, 86400);
  const m = parsePayMethods(input);
  if (typeof m === "string") throw new UserError(m);
  await q(`UPDATE seller_profiles SET pay_methods_enc=$2 WHERE user_id=$1 AND status='approved'`, [seller.id, m.length ? seal(JSON.stringify(m), `pay:${seller.id}`) : null]);
  await audit(seller, "seller.pay_methods", ["user", seller.id], { kinds: m.map((x) => x.kind) });
  await notify(seller.id, "security", "Your payment details changed", m.length ? `Buyers can pay you with ${m.map((x) => PAY_LABEL[x.kind]).join(", ")}.` : "You removed all payment details.", "/sell/payouts", { template: "pay_methods", content: { subject: "Your payment details were changed", heading: "Your payment details changed", intro: "The details buyers use to pay you were just changed. If this was not you, change your password now and contact support.", button: { label: "Check payment details", href: "/sell/payouts" } } });
  return m.length;
}
export const orderPayTo = (o: Pick<Order, "id" | "pay_to_enc">) => unpack(o.pay_to_enc, `payto:${o.id}`);

/* Order flow ------------------------------------------------------------------------- */
const PAY_HOURS = 2, REJECT_HOURS = 72, SILENT_HOURS = 24, OPEN_ORDERS = 10;
/** When a buyer who says they paid may ask staff to step in. */
export const canEscalate = (o: Pick<Order, "pay_via" | "status" | "buyer_paid_at" | "pay_rejected_at">) =>
  o.pay_via === "direct" && o.status === "pending_payment" && (!!o.pay_rejected_at || (!!o.buyer_paid_at && Date.now() - new Date(o.buyer_paid_at).getTime() > SILENT_HOURS * 3600_000));

export async function placeDirectOrders(buyer: { id: string }, key: string) {
  if ((await payMode()) !== "direct") throw new UserError("Paying sellers directly is switched off right now.");
  await limit(`checkout:${buyer.id}`, 20, 3600);
  const n = (await one<{ n: number }>(`SELECT ((SELECT count(*) FROM orders WHERE buyer_id=$1 AND pay_via='direct' AND status='pending_payment') + (SELECT count(*) FROM cart_items WHERE user_id=$1))::int n`, [buyer.id]))!.n;
  if (n > OPEN_ORDERS) throw new UserError(`You can have up to ${OPEN_ORDERS} unpaid orders. Pay or cancel some first.`);
  const checkout = await reserveCheckout(buyer.id, key, { hours: PAY_HOURS });
  const orders = await q<Order>(`SELECT * FROM orders WHERE checkout_id=$1 ORDER BY number`, [checkout]);
  for (const o of orders) await postSystem(o.id, `Order placed. The buyer pays the seller directly. Lootera does not hold this payment.`);
  return orders.map((o) => o.number);
}
const mine = (o: Order, id: string, side: "buyer" | "seller") => {
  if (o[`${side}_id`] !== id || o.pay_via !== "direct") throw new UserError("Order not found.");
  if (o.status !== "pending_payment") throw new UserError("This order is no longer waiting for payment.");
};
export async function markPaid(buyerId: string, orderId: string, kind: string, reference: string) {
  const o = await tx(async (c) => {
    const o = await lockOrder(c, orderId); mine(o, buyerId, "buyer");
    if (o.buyer_paid_at) throw new UserError("You already marked this order as paid.");
    if (!orderPayTo(o).some((m) => m.kind === kind)) throw new UserError("Choose how you paid.");
    const how = `${PAY_LABEL[kind as PayKind]}${reference.trim() ? `, reference: ${reference.trim().slice(0, 80)}` : ""}`;
    await q(`UPDATE orders SET buyer_paid_at=now(), buyer_paid_with=$2, pay_rejected_at=NULL WHERE id=$1`, [o.id, how], c);
    o.buyer_paid_with = how; return o;
  });
  const amount = money(o.total_cents, o.currency);
  await notify(o.seller_id, "orders", "Check for a payment", `Order #${o.number}: the buyer says they sent ${amount}.`, `/sell/orders/${o.number}`, { template: "direct_paid", content: { subject: `Check for a payment of ${amount}, order #${o.number}`, heading: "Did this payment arrive?", intro: "The buyer says they paid you. Look in your own account, not at a screenshot, then confirm on the order page. Do not deliver before the money is there.", rows: [["Product", o.snapshot.title], ["Paid with", o.buyer_paid_with!]], total: ["Amount", amount], button: { label: "Open order", href: `/sell/orders/${o.number}` } } });
  await postSystem(o.id, `The buyer marked this order as paid (${o.buyer_paid_with}). The seller now checks that ${amount} arrived.`);
}
export async function confirmPayment(sellerId: string, orderId: string) {
  const hours = (await settings()).order_confirmation_hours;
  const o = await tx(async (c) => {
    const o = await lockOrder(c, orderId); mine(o, sellerId, "seller");
    await move(c, o, "paid", sellerId, "Seller confirmed the payment arrived");
    await q(`UPDATE orders SET paid_at=now(), pay_rejected_at=NULL, deliver_by=now() + make_interval(mins => GREATEST($2, 15)) WHERE id=$1`, [o.id, o.snapshot.delivery_minutes], c);
    await q(`UPDATE listings SET sold_count = sold_count + $2 WHERE id=$1`, [o.listing_id, o.quantity], c);
    if (o.snapshot.delivery === "instant") {
      const items = await q<{ payload_enc: string }>(`UPDATE stock_items SET delivered_at=now() WHERE order_id=$1 AND delivered_at IS NULL RETURNING payload_enc`, [o.id], c);
      if (items.length === o.quantity) await markDelivered(c, o, items.map((i) => open(i.payload_enc, "stock")).join("\n"), null, hours);
    }
    return o;
  });
  const sent = (o.status as string) === "delivered";
  await notify(o.buyer_id, "orders", "The seller got your payment", o.snapshot.title, `/account/orders/${o.number}`, { template: "receipt", dedupe: `receipt:${o.id}`, content: { subject: `Payment confirmed for order #${o.number}`, heading: "Thanks for your purchase", intro: sent ? "The seller confirmed your payment and your order is ready." : `The seller confirmed your payment and will deliver within ${minutesLabel(Math.max(15, o.snapshot.delivery_minutes))}.`, rows: [["Product", o.snapshot.title], ["Quantity", String(o.quantity)], ...(o.buyer_paid_with ? [["Paid with", o.buyer_paid_with] as [string, string]] : [])], total: ["Paid to the seller", money(o.total_cents, o.currency)], button: { label: "View your order", href: `/account/orders/${o.number}` }, note: "You paid the seller directly. Lootera did not receive this money and cannot refund it, but you can report a problem on the order page." } });
  if (sent) await notify(o.buyer_id, "orders", "Your order is ready", o.snapshot.title, `/account/orders/${o.number}`, deliveredMail(o));
  await postSystem(o.id, sent ? "Payment confirmed by the seller. The order was delivered automatically." : "Payment confirmed by the seller.");
  await runBot(o.id, "order_paid").catch((e) => console.error("[bot]", e.message));
}
export async function rejectPayment(sellerId: string, orderId: string, reason: string) {
  if (reason.trim().length < 5) throw new UserError("Tell the buyer what is wrong, for example that nothing arrived.");
  const o = await tx(async (c) => {
    const o = await lockOrder(c, orderId); mine(o, sellerId, "seller");
    if (!o.buyer_paid_at) throw new UserError("The buyer has not marked this order as paid yet.");
    await q(`UPDATE orders SET buyer_paid_at=NULL, pay_rejected_at=now(), pay_by=now() + make_interval(hours => $2) WHERE id=$1`, [o.id, REJECT_HOURS], c);
    return o;
  });
  const why = reason.trim().slice(0, 300);
  await notify(o.buyer_id, "orders", "The seller did not find your payment", why, `/account/orders/${o.number}`, { template: "direct_missing", content: { subject: `The seller did not find your payment, order #${o.number}`, heading: "Your payment was not found", intro: `Check that it was sent to the right account. You can mark it as paid again, or report a problem if you did pay. Otherwise the order closes in ${REJECT_HOURS / 24} days.`, quote: why, button: { label: "Open order", href: `/account/orders/${o.number}` } } });
  await postSystem(o.id, `The seller did not find the payment: ${why}`);
}
/** Before payment, either side can walk away. After the buyer says they paid, only the seller or staff can close it. */
export async function cancelDirect(userId: string, orderId: string, side: "buyer" | "seller", reason = "") {
  const o = await tx(async (c) => {
    const o = await lockOrder(c, orderId);
    if (o[`${side}_id`] !== userId || o.pay_via !== "direct") throw new UserError("Order not found.");
    if (side === "buyer" ? o.status !== "pending_payment" : !["pending_payment", "paid"].includes(o.status)) throw new UserError("This order can no longer be cancelled.");
    if (side === "buyer" && o.buyer_paid_at) throw new UserError("You marked this as paid. Ask the seller to cancel and send the money back.");
    const paid = o.status === "paid";
    await move(c, o, "cancelled", userId, side === "buyer" ? "Cancelled by the buyer" : `Cancelled by the seller: ${reason.trim().slice(0, 250) || "no reason given"}`);
    await restock(c, o, paid); return Object.assign(o, { hadPaid: paid || !!o.buyer_paid_at });
  });
  const other = side === "buyer" ? o.seller_id : o.buyer_id, href = `${side === "buyer" ? "/sell" : "/account"}/orders/${o.number}`;
  if (side === "seller") await notify(other, "account", "Order cancelled by the seller", `Order #${o.number}`, href, { template: "direct_cancelled", dedupe: `cancelled:${o.id}`, content: { subject: `Order #${o.number} was cancelled`, heading: "The seller cancelled your order", intro: o.hadPaid ? `The seller must send ${money(o.total_cents, o.currency)} back to you directly. If it does not arrive, contact support with your proof of payment.` : "You do not need to pay. If you already did, contact support with your proof of payment.", rows: [["Product", o.snapshot.title], ["Reason", reason.trim() || "Not given"]], button: { label: "View order", href } } });
  else await notify(other, "orders", "Order cancelled", `Order #${o.number}: the buyer cancelled before paying.`, href);
  await postSystem(o.id, `Order cancelled by the ${side}.`);
}
/** Closes orders nobody paid. One the buyer marked as paid never closes by itself. */
export async function expireDirect() {
  const due = await q<{ id: string }>(`SELECT id FROM orders WHERE pay_via='direct' AND status='pending_payment' AND buyer_paid_at IS NULL AND pay_by < now() LIMIT 200`);
  let n = 0;
  for (const d of due) n += await tx(async (c) => {
    const o = await lockOrder(c, d.id);
    if (o.status !== "pending_payment" || o.buyer_paid_at || !o.pay_by || new Date(o.pay_by) > new Date()) return 0;
    await move(c, o, "cancelled", null, "Not paid in time"); await restock(c, o, false); return 1;
  });
  return n;
}
/** Staff can close a direct order either way, but cannot move money that never passed through Lootera. */
export async function resolveDirect(staff: { id: string; role: string }, disputeId: string, orderId: string, outcome: "buyer" | "seller", note: string) {
  await tx(async (c) => {
    const o = await lockOrder(c, orderId);
    const r = await one(`UPDATE disputes SET status=$2, resolution_note=$3, resolved_by=$4, resolved_at=now() WHERE id=$1 AND status NOT LIKE 'resolved%' RETURNING id`, [disputeId, `resolved_${outcome}`, note, staff.id], c);
    if (!r) throw new UserError("This dispute is already closed.");
    if (outcome === "seller" && o.paid_at) await complete(c, o, staff.id, "Dispute decided for the seller");
    else { await move(c, o, "cancelled", staff.id, outcome === "buyer" ? "Decided for the buyer. The seller must send the money back" : "Decided for the seller. No payment was found"); if (!o.delivered_at) await restock(c, o, !!o.paid_at); }
  });
}
