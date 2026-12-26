import type Stripe from "stripe";
import { one, q, tx, UserError, type Tx } from "./db";
import { open, seal } from "./crypto";
import { sendMail } from "./email";
import { audit, limit } from "./guard";
import { notify } from "./notify";
import { settings } from "./settings";
import { APP, stripe, paymentsReady } from "./stripe";
import { computeOrderAmounts } from "../lib/money";
import { assertTransition, type OrderStatus } from "../lib/orderState";
import { money, minutesLabel } from "../lib/format";
import { postSystem, runBot } from "./chat";
import { cancelDirect, canEscalate, expireDirect, resolveDirect } from "./direct";

export type Order = {
  id: string; number: number; buyer_id: string; seller_id: string; listing_id: string; checkout_id: string; quantity: number; listing_cents: number; surcharge_cents: number; total_cents: number;
  seller_earnings_cents: number; currency: string; status: OrderStatus; snapshot: { title: string; delivery: string; delivery_minutes: number; category?: string; game?: string; image?: string | null; description?: string; instructions?: string };
  delivered_at: Date | null; confirm_by: Date | null; completed_at: Date | null; created_at: Date; paid_at: Date | null; deliver_by: Date | null; refunded_cents: number; seller_refunded_cents: number;
  release_state: string; delivery_enc: string | null; stripe_transfer_id: string | null; release_error: string | null;
  pay_via: "stripe" | "direct"; pay_to_enc: string | null; pay_by: Date | null; buyer_paid_at: Date | null; buyer_paid_with: string | null; pay_rejected_at: Date | null;
};
const site = () => process.env.SITE_URL ?? "http://localhost:3000";

export async function move(c: Tx, o: Order, to: OrderStatus, actorId: string | null, note?: string) {
  assertTransition(o.status, to);
  await q(`UPDATE orders SET status=$2 WHERE id=$1`, [o.id, to], c);
  await q(`INSERT INTO order_events (order_id, from_status, to_status, actor_id, note) VALUES ($1,$2,$3,$4,$5)`, [o.id, o.status, to, actorId, note ?? null], c);
  o.status = to;
}
export const lockOrder = async (c: Tx, id: string) => {
  const o = await one<Order>(`SELECT * FROM orders WHERE id=$1 FOR UPDATE`, [id], c);
  if (!o) throw new UserError("Order not found.");
  return o;
};
const ledger = (c: Tx, o: { id: string; currency: string }, account: string, owner: string | null, amount: number, ref: string) =>
  amount === 0 ? Promise.resolve([]) : q(`INSERT INTO ledger_entries (order_id, account, owner_id, amount_cents, currency, ref) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING`, [o.id, account, owner, amount, o.currency, ref], c);

/** Puts reserved stock back on sale. */
export async function restock(c: Tx, o: Order, sold: boolean) {
  await q(`UPDATE stock_items SET order_id=NULL WHERE order_id=$1 AND delivered_at IS NULL`, [o.id], c);
  await q(`UPDATE listings SET stock = stock + $2, sold_count = GREATEST(0, sold_count - $3) WHERE id=$1`, [o.listing_id, o.quantity, sold ? o.quantity : 0], c);
}

/* Checkout ------------------------------------------------------------------ */
/** Reserves stock and creates one order per cart line, all or nothing. Prices come from the database only. */
export async function reserveCheckout(buyerId: string, idempotencyKey: string, direct?: { hours: number }) {
  const s = await settings();
  if (s.maintenance_mode) throw new UserError("Checkout is paused for maintenance. Your cart is saved.");
  return tx(async (c) => {
    // Serialises double submits from the same buyer.
    await q(`SELECT id FROM users WHERE id=$1 FOR UPDATE`, [buyerId], c);
    const prior = await one<{ id: string; status: string }>(`SELECT id, status FROM checkouts WHERE buyer_id=$1 AND idempotency_key=$2`, [buyerId, idempotencyKey], c);
    if (prior) { if (prior.status === (direct ? "direct" : "open")) return prior.id; throw new UserError("That checkout has already finished. Refresh your cart."); }
    const lines = await q<{ quantity: number; id: string; seller_id: string; title: string; description: string; instructions: string; price_cents: number; currency: string; stock: number; status: string; delivery: string; delivery_minutes: number; seller_ok: boolean; pay_methods_enc: string | null; category: string; game: string | null; image: string | null }>(
      `SELECT ci.quantity, l.id, l.seller_id, l.title, l.description, l.instructions, l.price_cents, l.currency, l.stock, l.status, l.delivery, l.delivery_minutes,
              (sp.status = 'approved' AND u.status = 'active') AS seller_ok, sp.pay_methods_enc, cat.name AS category, g.name AS game,
              (SELECT file_id FROM listing_images i WHERE i.listing_id = l.id ORDER BY position LIMIT 1) AS image
         FROM cart_items ci JOIN listings l ON l.id = ci.listing_id JOIN seller_profiles sp ON sp.user_id = l.seller_id JOIN users u ON u.id = l.seller_id
         JOIN categories cat ON cat.id = l.category_id LEFT JOIN categories g ON g.id = cat.parent_id
        WHERE ci.user_id = $1 ORDER BY l.id FOR UPDATE OF l`, [buyerId], c);
    if (!lines.length) throw new UserError("Your cart is empty.");
    for (const l of lines) {
      if (l.seller_id === buyerId) throw new UserError(`"${l.title}" is your own listing. Remove it to continue.`);
      if (l.status !== "active" || !l.seller_ok) throw new UserError(`"${l.title}" is no longer available. Remove it to continue.`);
      if (l.stock < l.quantity) throw new UserError(l.stock === 0 ? `"${l.title}" just sold out.` : `Only ${l.stock} left of "${l.title}".`);
      if (direct && !l.pay_methods_enc) throw new UserError(`The seller of "${l.title}" has not added payment details yet. Remove it to continue.`);
      if (l.currency !== lines[0].currency) throw new UserError("Items in different currencies need separate checkouts.");
    }
    const priced = lines.map((l) => ({ l, a: computeOrderAmounts(l.price_cents, l.quantity, direct ? 0 : s.service_surcharge_bps) }));
    const total = priced.reduce((t, p) => t + p.a.totalCents, 0);
    if (!direct && total < 50) throw new UserError("The smallest card payment is 0.50. Add another item to continue.");
    const co = (await one<{ id: string }>(`INSERT INTO checkouts (buyer_id, total_cents, currency, idempotency_key, expires_at, status) VALUES ($1,$2,$3,$4, now() + make_interval(mins => $5), $6) RETURNING id`, [buyerId, total, lines[0].currency, idempotencyKey, direct ? direct.hours * 60 : s.checkout_expiry_minutes, direct ? "direct" : "open"], c))!;
    for (const { l, a } of priced) {
      const snapshot = { title: l.title, description: l.description, instructions: l.instructions, delivery: l.delivery, delivery_minutes: l.delivery_minutes, category: l.category, game: l.game, image: l.image };
      const o = (await one<{ id: string }>(`INSERT INTO orders (buyer_id, seller_id, listing_id, checkout_id, quantity, listing_cents, surcharge_cents, total_cents, seller_earnings_cents, currency, snapshot, idempotency_key) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
        [buyerId, l.seller_id, l.id, co.id, l.quantity, a.listingCents, a.surchargeCents, a.totalCents, a.sellerEarningsCents, l.currency, snapshot, `${co.id}:${l.id}`], c))!;
      if (direct) {
        await q(`UPDATE orders SET pay_via='direct', pay_to_enc=$2, pay_by=now() + make_interval(hours => $3) WHERE id=$1`, [o.id, seal(open(l.pay_methods_enc!, `pay:${l.seller_id}`), `payto:${o.id}`), direct.hours], c);
        await q(`INSERT INTO conversations (order_id, buyer_id, seller_id) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`, [o.id, buyerId, l.seller_id], c);
        await q(`DELETE FROM cart_items WHERE user_id=$1 AND listing_id=$2`, [buyerId, l.id], c);
      }
      await q(`UPDATE listings SET stock = stock - $2 WHERE id=$1`, [l.id, l.quantity], c);
      if (l.delivery === "instant") {
        const got = await q(`UPDATE stock_items SET order_id=$1 WHERE id IN (SELECT id FROM stock_items WHERE listing_id=$2 AND order_id IS NULL ORDER BY created_at, id LIMIT $3 FOR UPDATE SKIP LOCKED) RETURNING id`, [o.id, l.id, l.quantity], c);
        if (got.length !== l.quantity) throw new UserError(`"${l.title}" just sold out.`);
      }
    }
    return co.id;
  });
}
/** Hosted Stripe Checkout. Card data never reaches our servers. */
export async function startCheckout(buyer: { id: string; email: string }, idempotencyKey: string): Promise<string> {
  if (!paymentsReady()) stripe();
  await limit(`checkout:${buyer.id}`, 20, 3600);
  const id = await reserveCheckout(buyer.id, idempotencyKey);
  const orders = await q<Order>(`SELECT * FROM orders WHERE checkout_id=$1 ORDER BY number`, [id]);
  const fee = orders.reduce((t, o) => t + o.surcharge_cents, 0);
  const currency = orders[0].currency.toLowerCase();
  try {
    const s = await stripe().checkout.sessions.create({
      mode: "payment", customer_email: buyer.email, client_reference_id: id, metadata: { app: APP, kind: "checkout", checkout_id: id }, branding_settings: { display_name: "Lootera" },
      payment_intent_data: { metadata: { app: APP, kind: "checkout", checkout_id: id }, transfer_group: id, statement_descriptor_suffix: "LOOTERA" },
      expires_at: Math.floor(Date.now() / 1000) + 31 * 60,
      line_items: [
        ...orders.map((o) => ({ quantity: 1, price_data: { currency, unit_amount: o.listing_cents, product_data: { name: `${o.snapshot.title}${o.quantity > 1 ? ` × ${o.quantity}` : ""}`.slice(0, 200) } } })),
        ...(fee ? [{ quantity: 1, price_data: { currency, unit_amount: fee, product_data: { name: "Lootera service fee" } } }] : []),
      ],
      success_url: `${site()}/checkout/result?id=${id}`, cancel_url: `${site()}/cart?cancelled=${id}`,
    }, { idempotencyKey: `checkout_${id}` });
    await q(`UPDATE checkouts SET stripe_session_id=$2 WHERE id=$1`, [id, s.id]);
    return s.url!;
  } catch (e) {
    await expireCheckout(id);
    if (e instanceof UserError) throw e;
    console.error("[checkout] provider error", (e as Error).message);
    throw new UserError("The payment page could not be opened. Nothing was charged. Try again in a moment.");
  }
}
export async function expireCheckout(id: string, status: "expired" | "failed" = "expired") {
  await tx(async (c) => {
    const co = await one<{ status: string }>(`SELECT status FROM checkouts WHERE id=$1 FOR UPDATE`, [id], c);
    if (!co || co.status !== "open") return;
    await q(`UPDATE checkouts SET status=$2 WHERE id=$1`, [id, status], c);
    for (const o of await q<Order>(`SELECT * FROM orders WHERE checkout_id=$1 ORDER BY listing_id FOR UPDATE`, [id], c)) {
      await move(c, o, "cancelled", null, status === "failed" ? "Payment failed" : "Checkout expired");
      await q(`UPDATE stock_items SET order_id=NULL WHERE order_id=$1 AND delivered_at IS NULL`, [o.id], c);
      await q(`UPDATE listings SET stock = stock + $2 WHERE id=$1`, [o.listing_id, o.quantity], c);
    }
  });
}
/** Buyer pressed back on the payment page. Close the session first so it cannot be paid after stock is released. */
export async function cancelCheckout(buyerId: string, id: string) {
  const co = await one<{ id: string; stripe_session_id: string | null }>(`SELECT id, stripe_session_id FROM checkouts WHERE id=$1 AND buyer_id=$2 AND status='open'`, [id, buyerId]);
  if (co) await closeSession(co);
}
async function closeSession(co: { id: string; stripe_session_id: string | null }) {
  if (co.stripe_session_id) {
    try { await stripe().checkout.sessions.expire(co.stripe_session_id); }
    catch {
      const s = await stripe().checkout.sessions.retrieve(co.stripe_session_id);
      if (s.status === "complete") { if (s.payment_status === "paid") await settleCheckout(s); return; }
    }
  }
  await expireCheckout(co.id);
}

/** Called only from a verified webhook or a server-side session lookup. Safe to run any number of times. */
export async function settleCheckout(s: Pick<Stripe.Checkout.Session, "metadata" | "amount_total" | "currency" | "payment_intent" | "payment_status">) {
  const id = s.metadata?.checkout_id;
  if (!id || s.payment_status !== "paid") return;
  const intent = typeof s.payment_intent === "string" ? s.payment_intent : (s.payment_intent?.id ?? null);
  if (!intent) throw new Error("Paid session without a payment intent");
  const cfg = await settings();
  const result = await tx(async (c) => {
    const co = await one<{ id: string; status: string; total_cents: number; currency: string; buyer_id: string }>(`SELECT * FROM checkouts WHERE id=$1 FOR UPDATE`, [id], c);
    if (!co) throw new Error("Unknown checkout");
    if (co.status === "paid") return null;
    if (co.status !== "open") return { late: true as const };
    if (s.amount_total !== co.total_cents || s.currency?.toUpperCase() !== co.currency) throw new Error("Paid amount does not match the checkout");
    await q(`UPDATE checkouts SET status='paid', paid_at=now(), stripe_payment_intent_id=$2 WHERE id=$1`, [id, intent], c);
    const orders = await q<Order>(`SELECT * FROM orders WHERE checkout_id=$1 ORDER BY listing_id FOR UPDATE`, [id], c);
    for (const o of orders) {
      await move(c, o, "paid", null, "Payment confirmed");
      await q(`UPDATE orders SET paid_at=now(), release_state='held', deliver_by=now() + make_interval(mins => GREATEST($2, 15)) WHERE id=$1`, [o.id, o.snapshot.delivery_minutes], c);
      await q(`UPDATE listings SET sold_count = sold_count + $2 WHERE id=$1`, [o.listing_id, o.quantity], c);
      await q(`INSERT INTO payments (order_id, stripe_payment_intent_id, amount_cents, status) VALUES ($1,$2,$3,'succeeded') ON CONFLICT DO NOTHING`, [o.id, intent, o.total_cents], c);
      await ledger(c, o, "customer_payment", o.buyer_id, o.total_cents, intent);
      await ledger(c, o, "seller_earnings", o.seller_id, o.seller_earnings_cents, intent);
      await ledger(c, o, "platform_fee", null, o.surcharge_cents, intent);
      await q(`INSERT INTO conversations (order_id, buyer_id, seller_id) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`, [o.id, o.buyer_id, o.seller_id], c);
      if (o.snapshot.delivery === "instant") {
        const items = await q<{ id: string; payload_enc: string }>(`UPDATE stock_items SET delivered_at=now() WHERE order_id=$1 AND delivered_at IS NULL RETURNING id, payload_enc`, [o.id], c);
        if (items.length === o.quantity) await markDelivered(c, o, items.map((i) => open(i.payload_enc, "stock")).join("\n"), null, cfg.order_confirmation_hours);
      }
    }
    await q(`DELETE FROM cart_items WHERE user_id=$1 AND listing_id = ANY($2)`, [co.buyer_id, orders.map((o) => o.listing_id)], c);
    return { late: false as const, co, orders };
  });
  if (!result) return;
  if (result.late) {
    // Money arrived for a checkout whose stock was already released: send it straight back.
    await stripe().refunds.create({ payment_intent: intent, metadata: { checkout_id: id, reason: "late_payment" } }, { idempotencyKey: `late_${id}` });
    await audit(null, "payment.late_refunded", ["checkout", id]);
    return;
  }
  const { co, orders } = result;
  const buyer = (await one<{ email: string; username: string }>(`SELECT email, username FROM users WHERE id=$1`, [co.buyer_id]))!;
  const fee = orders.reduce((t, o) => t + o.surcharge_cents, 0);
  await sendMail(buyer.email, "receipt", {
    subject: `Receipt for order ${orders.map((o) => `#${o.number}`).join(", ")}`, heading: "Thanks for your purchase", intro: `Hi ${buyer.username}, your payment went through. Here is everything you bought.`,
    rows: [...orders.map((o) => [`${o.snapshot.title}${o.quantity > 1 ? ` × ${o.quantity}` : ""} (#${o.number})`, money(o.listing_cents, o.currency)] as [string, string]), ["Lootera service fee", money(fee, co.currency)], ["Payment reference", intent]],
    total: ["Total paid", money(co.total_cents, co.currency)], button: { label: "View your orders", href: "/account/orders" }, note: "Your payment is held until you confirm delivery. Confirm an order only after you have checked what you received.",
  }, { userId: co.buyer_id, dedupe: `receipt:${id}` });
  for (const o of orders) {
    await notify(o.buyer_id, "orders", o.status === "delivered" ? "Your order is ready" : "Payment confirmed", o.snapshot.title, `/account/orders/${o.number}`, o.status === "delivered" ? deliveredMail(o) : undefined);
    await notify(o.seller_id, "orders", "New order", `${o.snapshot.title} × ${o.quantity}`, `/sell/orders/${o.number}`, { template: "new_order", dedupe: `new_order:${o.id}`, content: { subject: `New order #${o.number}`, heading: "You made a sale", intro: o.status === "delivered" ? "Your stock was delivered to the buyer automatically." : `Deliver this order within ${minutesLabel(Math.max(15, o.snapshot.delivery_minutes))}.`, rows: [["Product", o.snapshot.title], ["Quantity", String(o.quantity)]], total: ["You earn", money(o.seller_earnings_cents, o.currency)], button: { label: "Open order", href: `/sell/orders/${o.number}` } } });
    await postSystem(o.id, o.status === "delivered" ? "Payment confirmed. The order was delivered automatically." : "Payment confirmed. The seller has been notified.");
    await runBot(o.id, "order_paid").catch((e) => console.error("[bot]", e.message));
  }
  await recordCosts(intent, orders).catch((e) => console.error("[ledger] processing cost pending", e.message));
}
/** Stripe's own fee is a Lootera cost. It is booked separately and never taken from the seller. */
async function recordCosts(intent: string, orders: Order[]) {
  const pi = await stripe().paymentIntents.retrieve(intent, { expand: ["latest_charge.balance_transaction"] });
  const ch = pi.latest_charge as Stripe.Charge | null;
  if (!ch) return;
  await q(`UPDATE checkouts SET stripe_charge_id=$2 WHERE stripe_payment_intent_id=$1`, [intent, ch.id]);
  const bt = ch.balance_transaction as Stripe.BalanceTransaction | null;
  if (!bt || bt.currency.toUpperCase() !== orders[0].currency) return;
  const total = orders.reduce((t, o) => t + o.total_cents, 0);
  let left = bt.fee;
  await tx(async (c) => {
    for (const [i, o] of orders.entries()) {
      const part = i === orders.length - 1 ? left : Math.round((bt.fee * o.total_cents) / total);
      left -= part;
      await ledger(c, o, "processing_cost", null, -part, bt.id);
    }
  });
}

/* Delivery and confirmation -------------------------------------------------- */
export async function markDelivered(c: Tx, o: Order, content: string, actorId: string | null, hours: number) {
  await move(c, o, "delivered", actorId, actorId ? "Delivered by seller" : "Delivered automatically");
  await q(`UPDATE orders SET delivery_enc=$2, delivered_at=now(), confirm_by=now() + make_interval(hours => $3) WHERE id=$1`, [o.id, seal(content, `delivery:${o.id}`), hours], c);
}
export const deliveredMail = (o: Order) => ({
  template: "delivered", dedupe: `delivered:${o.id}`,
  content: { subject: `Order #${o.number} was delivered`, heading: "Your order is ready", intro: `${o.snapshot.title} has been delivered. Open the order to see it, check that everything works, then confirm.`, rows: [["Product", o.snapshot.title], ["Quantity", String(o.quantity)], ["Paid", money(o.total_cents, o.currency)]] as [string, string][], button: { label: "View what you received", href: `/account/orders/${o.number}` }, note: "Codes and account details are only shown on the order page, never by email, so nobody who can read your inbox can take them." },
});
export const readDelivery = (o: Pick<Order, "id" | "delivery_enc">) => (o.delivery_enc ? open(o.delivery_enc, `delivery:${o.id}`) : null);

export async function deliverOrder(sellerId: string, orderId: string, content: string) {
  if (content.trim().length < 2) throw new UserError("Add what the buyer needs to receive the product.");
  if (content.length > 10_000) throw new UserError("Delivery details can be up to 10,000 characters.");
  const hours = (await settings()).order_confirmation_hours;
  const o = await tx(async (c) => {
    const o = await lockOrder(c, orderId);
    if (o.seller_id !== sellerId) throw new UserError("Order not found.");
    if (o.status !== "paid") throw new UserError("This order is not waiting for delivery.");
    await markDelivered(c, o, content.trim(), sellerId, hours);
    return o;
  });
  await notify(o.buyer_id, "orders", "Your order was delivered", o.snapshot.title, `/account/orders/${o.number}`, deliveredMail(o));
  await postSystem(o.id, `The seller marked this order as delivered. Check it and confirm within ${hours} hours, or report a problem.`);
  await runBot(o.id, "order_delivered").catch(() => {});
}
export async function confirmOrder(orderId: string, buyerId: string | null) {
  const o = await tx(async (c) => {
    const o = await lockOrder(c, orderId);
    if (buyerId && o.buyer_id !== buyerId) throw new UserError("Order not found.");
    if (o.status !== "delivered") throw new UserError("This order cannot be confirmed right now.");
    if (!buyerId && (!o.confirm_by || new Date(o.confirm_by) > new Date())) throw new UserError("Not due yet.");
    await complete(c, o, buyerId, buyerId ? "Confirmed by buyer" : "Confirmed automatically after the review period");
    return o;
  });
  await afterComplete(o);
}
export async function complete(c: Tx, o: Order, actorId: string | null, note: string) {
  await move(c, o, "completed", actorId, note);
  await q(`UPDATE orders SET completed_at=now(), release_state=CASE pay_via WHEN 'direct' THEN 'none' ELSE 'eligible' END WHERE id=$1`, [o.id], c);
}
async function afterComplete(o: Order) {
  await notify(o.seller_id, "orders", "Order completed", o.pay_via === "direct" ? `${o.snapshot.title}: the buyer confirmed everything is fine.` : `${o.snapshot.title}: your earnings are cleared for transfer.`, `/sell/orders/${o.number}`);
  await notify(o.buyer_id, "orders", "How was it?", `Leave a review for ${o.snapshot.title}.`, `/account/orders/${o.number}#review`);
  await postSystem(o.id, "Order completed. Thanks for trading on Lootera.");
  if (o.pay_via === "stripe") await releaseOrder(o.id).catch((e) => console.error("[release]", e.message));
}

/** Pays the seller their full listing price from the held charge. The claim step stops two workers sending twice. */
export async function releaseOrder(orderId: string) {
  const delay = (await settings()).release_delay_hours;
  const o = await one<Order & { account: string | null; payouts_enabled: boolean; charge: string | null }>(
    `UPDATE orders o SET release_state='transferring', release_error=NULL FROM seller_profiles sp, checkouts co, users u
      WHERE o.id=$1 AND o.pay_via='stripe' AND sp.user_id=o.seller_id AND u.id=o.seller_id AND co.id=o.checkout_id AND o.status='completed' AND o.release_state IN ('eligible','failed')
        AND sp.status='approved' AND u.status='active' AND sp.payouts_enabled AND sp.stripe_account_id IS NOT NULL AND o.completed_at <= now() - make_interval(hours => $2)
      RETURNING o.*, sp.stripe_account_id AS account, sp.payouts_enabled, co.stripe_charge_id AS charge`, [orderId, delay]);
  if (!o) return false;
  const amount = o.seller_earnings_cents - o.seller_refunded_cents;
  try {
    if (amount > 0) {
      const t = await stripe().transfers.create({ amount, currency: o.currency.toLowerCase(), destination: o.account!, transfer_group: o.checkout_id, ...(o.charge ? { source_transaction: o.charge } : {}), metadata: { order_id: o.id, order_number: String(o.number) } }, { idempotencyKey: `transfer_${o.id}` });
      await tx(async (c) => {
        await q(`UPDATE orders SET release_state='transferred', stripe_transfer_id=$2 WHERE id=$1`, [o.id, t.id], c);
        await ledger(c, o, "transfer", o.seller_id, -amount, t.id);
      });
      await notify(o.seller_id, "orders", "Earnings sent", `${money(amount, o.currency)} for order #${o.number} is on its way to your payout account.`, "/sell/payouts", { template: "payout", dedupe: `payout:${o.id}`, content: { subject: `${money(amount, o.currency)} sent for order #${o.number}`, heading: "Your earnings are on the way", intro: "The buyer's payment was released to your connected Stripe account.", rows: [["Order", `#${o.number}`], ["Product", o.snapshot.title]], total: ["Amount", money(amount, o.currency)], button: { label: "View payouts", href: "/sell/payouts" } } });
    } else await q(`UPDATE orders SET release_state='refunded' WHERE id=$1`, [o.id]);
    return true;
  } catch (e) {
    await q(`UPDATE orders SET release_state='failed', release_error=$2 WHERE id=$1`, [o.id, String((e as Error).message).slice(0, 300)]);
    return false;
  }
}

/* Disputes and refunds --------------------------------------------------------- */
export const DISPUTE_REASONS = { not_delivered: "Nothing was delivered", not_as_described: "Not as described", not_working: "It does not work", other: "Something else" } as const;
export async function openDispute(buyerId: string, orderId: string, category: string, reason: string) {
  if (!(category in DISPUTE_REASONS)) throw new UserError("Choose what went wrong.");
  if (reason.trim().length < 20) throw new UserError("Describe the problem in at least 20 characters.");
  const { o, id } = await tx(async (c) => {
    const o = await lockOrder(c, orderId);
    if (o.buyer_id !== buyerId) throw new UserError("Order not found.");
    const unpaid = canEscalate(o);
    if (o.status !== "delivered" && o.status !== "paid" && !unpaid) throw new UserError("A problem can be reported until the order is confirmed.");
    if (o.status === "paid" && o.deliver_by && new Date(o.deliver_by) > new Date()) throw new UserError("The seller still has time to deliver. Message them first.");
    await move(c, o, "disputed", buyerId, "Problem reported by buyer");
    const d = (await one<{ id: string }>(`INSERT INTO disputes (order_id, opened_by, reason, category, status) VALUES ($1,$2,$3,$4,'waiting_seller') RETURNING id`, [o.id, buyerId, reason.trim().slice(0, 4000), category], c))!;
    return { o, id: d.id };
  });
  await notify(o.seller_id, "account", "A buyer reported a problem", `Order #${o.number}: respond with your evidence.`, `/sell/orders/${o.number}`, { template: "dispute", dedupe: `dispute:${id}`, content: { subject: `Problem reported on order #${o.number}`, heading: "A buyer reported a problem", intro: `${o.pay_via === "direct" ? "Lootera staff will look at this order." : "Payment for this order is on hold until the dispute is resolved."} Reply with your side and any evidence.`, rows: [["Product", o.snapshot.title], ["Reason", DISPUTE_REASONS[category as keyof typeof DISPUTE_REASONS]]], button: { label: "Respond", href: `/sell/orders/${o.number}` } } });
  await postSystem(o.id, `The buyer reported a problem.${o.pay_via === "direct" ? "" : " The payment is on hold."} Lootera staff can now see this conversation.`);
  return id;
}
/**
 * Refund through Stripe, then book it. The pending row is written first, so a crash between the two leaves a trace
 * that the idempotency key makes safe to retry.
 */
export async function refundOrder(orderId: string, amount: number, reason: string, by: { id: string; role: string } | null, finish: "refunded" | "completed" | "cancelled" = "refunded", resolution?: { id: string; status: string; note: string }) {
  const { o, refundId, intent } = await tx(async (c) => {
    const o = await lockOrder(c, orderId);
    if (o.pay_via === "direct") throw new UserError("The buyer paid the seller directly, so only the seller can send the money back.");
    if (["transferring", "transferred"].includes(o.release_state)) throw new UserError("The seller has already been paid for this order. It can no longer be refunded here.");
    assertTransition(o.status, finish);
    if (!Number.isSafeInteger(amount) || amount <= 0 || amount > o.total_cents - o.refunded_cents) throw new UserError("Enter an amount up to the total paid.");
    if (await one(`SELECT 1 FROM refunds WHERE order_id=$1 AND status='pending'`, [o.id], c)) throw new UserError("A refund for this order is already being processed.");
    const p = await one<{ stripe_payment_intent_id: string }>(`SELECT stripe_payment_intent_id FROM payments WHERE order_id=$1`, [o.id], c);
    if (!p) throw new UserError("This order has no payment to refund.");
    const r = (await one<{ id: string }>(`INSERT INTO refunds (order_id, amount_cents, reason, created_by) VALUES ($1,$2,$3,$4) RETURNING id`, [o.id, amount, reason, by?.id ?? null], c))!;
    return { o, refundId: r.id, intent: p.stripe_payment_intent_id };
  });
  let stripeId: string;
  try {
    stripeId = (await stripe().refunds.create({ payment_intent: intent, amount, metadata: { order_id: o.id, refund_id: refundId } }, { idempotencyKey: `refund_${refundId}` })).id;
  } catch (e) {
    await q(`UPDATE refunds SET status='failed', error=$2 WHERE id=$1`, [refundId, String((e as Error).message).slice(0, 300)]);
    throw new UserError("Stripe did not accept the refund. The order was not changed.");
  }
  const sellerPart = Math.round((amount * o.listing_cents) / o.total_cents);
  const done = await tx(async (c) => {
    const o = await lockOrder(c, orderId);
    await q(`UPDATE refunds SET status='succeeded', stripe_refund_id=$2 WHERE id=$1`, [refundId, stripeId], c);
    await q(`UPDATE orders SET refunded_cents = refunded_cents + $2, seller_refunded_cents = seller_refunded_cents + $3 WHERE id=$1`, [o.id, amount, sellerPart], c);
    await q(`UPDATE payments SET refunded_cents = refunded_cents + $2, status = CASE WHEN refunded_cents + $2 >= amount_cents THEN 'refunded' ELSE 'partially_refunded' END, updated_at=now() WHERE order_id=$1`, [o.id, amount], c);
    await ledger(c, o, "refund", o.buyer_id, -amount, stripeId);
    await ledger(c, o, "seller_earnings", o.seller_id, -sellerPart, stripeId);
    await ledger(c, o, "platform_fee", null, -(amount - sellerPart), stripeId);
    if (finish === "completed") await complete(c, o, by?.id ?? null, "Partial refund, remainder released to seller");
    else {
      if (finish === "cancelled" && o.snapshot.delivery === "manual") await q(`UPDATE listings SET stock = stock + $2, sold_count = GREATEST(0, sold_count - $2) WHERE id=$1`, [o.listing_id, o.quantity], c);
      await move(c, o, finish, by?.id ?? null, reason);
      await q(`UPDATE orders SET release_state='refunded' WHERE id=$1`, [o.id], c);
    }
    if (resolution) await q(`UPDATE disputes SET status=$2, resolution_note=$3, resolved_by=$4, resolved_at=now() WHERE id=$1`, [resolution.id, resolution.status, resolution.note, by?.id ?? null], c);
    await audit(by, "order.refunded", ["order", o.id], { amount_cents: amount, reason }, c);
    return o;
  });
  await notify(o.buyer_id, "account", "Refund issued", `${money(amount, o.currency)} for order #${o.number}`, `/account/orders/${o.number}`, { template: "refund", dedupe: `refund:${refundId}`, content: { subject: `Refund for order #${o.number}`, heading: "Your refund is on the way", intro: "We sent the refund to your original payment method. Banks usually take 5 to 10 days to show it.", rows: [["Product", o.snapshot.title], ["Reason", reason]], total: ["Refunded", money(amount, o.currency)], button: { label: "View order", href: `/account/orders/${o.number}` } } });
  await notify(o.seller_id, "account", finish === "completed" ? "Partial refund issued" : "Order refunded", `Order #${o.number}: ${money(amount, o.currency)} went back to the buyer.`, `/sell/orders/${o.number}`);
  if (finish === "completed") await afterComplete(done);
}
export async function sellerCancel(sellerId: string, orderId: string, reason: string) {
  const o = await one<Order>(`SELECT * FROM orders WHERE id=$1 AND seller_id=$2`, [orderId, sellerId]);
  if (!o) throw new UserError("Order not found.");
  if (o.pay_via === "direct") return cancelDirect(sellerId, orderId, "seller", reason);
  if (o.status !== "paid") throw new UserError("Only orders waiting for delivery can be cancelled.");
  await refundOrder(o.id, o.total_cents, reason.trim().slice(0, 300) || "Cancelled by the seller", { id: sellerId, role: "seller" }, "cancelled");
}
export async function resolveDispute(staff: { id: string; role: string }, disputeId: string, outcome: "buyer" | "seller" | "split", amount: number, note: string) {
  if (note.trim().length < 10) throw new UserError("Explain the decision in at least 10 characters. Both sides will see it.");
  const d = await one<{ id: string; order_id: string; status: string }>(`SELECT * FROM disputes WHERE id=$1`, [disputeId]);
  if (!d || d.status.startsWith("resolved")) throw new UserError("This dispute is already closed.");
  const o = (await one<Order>(`SELECT * FROM orders WHERE id=$1`, [d.order_id]))!;
  if (o.buyer_id === staff.id || o.seller_id === staff.id) throw new UserError("You are part of this order, so someone else must decide it.");
  if (o.pay_via === "direct") {
    if (outcome === "split") throw new UserError("Lootera did not receive this payment, so it cannot be split. Decide for one side.");
    await resolveDirect(staff, d.id, o.id, outcome, note);
  } else if (outcome === "buyer") await refundOrder(o.id, o.total_cents - o.refunded_cents, "Dispute decided for the buyer", staff, "refunded", { id: d.id, status: "resolved_buyer", note });
  else if (outcome === "split") {
    if (amount >= o.total_cents) throw new UserError("For a full refund, decide for the buyer instead.");
    await refundOrder(o.id, amount, "Dispute settled with a partial refund", staff, "completed", { id: d.id, status: "resolved_split", note });
  } else {
    const done = await tx(async (c) => {
      const o = await lockOrder(c, d.order_id);
      const r = await one(`UPDATE disputes SET status='resolved_seller', resolution_note=$2, resolved_by=$3, resolved_at=now() WHERE id=$1 AND status NOT LIKE 'resolved%' RETURNING id`, [d.id, note, staff.id], c);
      if (!r) throw new UserError("This dispute is already closed.");
      await complete(c, o, staff.id, "Dispute decided for the seller");
      return o;
    });
    await afterComplete(done);
  }
  await audit(staff, "dispute.resolved", ["dispute", d.id], { outcome, amount_cents: outcome === "split" ? amount : undefined });
  for (const [u, base] of [[o.buyer_id, "/account/orders"], [o.seller_id, "/sell/orders"]]) await notify(u, "account", "Dispute decided", note.slice(0, 200), `${base}/${o.number}`, { template: "dispute_resolved", dedupe: `resolved:${d.id}:${u}`, content: { subject: `Decision on order #${o.number}`, heading: "Your dispute was decided", intro: `Lootera staff reviewed order #${o.number}.`, quote: note, button: { label: "View order", href: `${base}/${o.number}` } } });
}

/* Donations and webhooks ---------------------------------------------------------- */
export async function startDonation(user: { id: string; email: string } | null, cents: number) {
  if (!Number.isSafeInteger(cents) || cents < 100 || cents > 100_000) throw new UserError("Choose an amount between 1 and 1,000.");
  const cur = (await settings()).currency;
  const client = stripe();
  const d = (await one<{ id: string }>(`INSERT INTO donations (user_id, amount_cents, currency) VALUES ($1,$2,$3) RETURNING id`, [user?.id ?? null, cents, cur]))!;
  const s = await client.checkout.sessions.create({ mode: "payment", submit_type: "donate", customer_email: user?.email, metadata: { app: APP, kind: "donation", donation_id: d.id }, branding_settings: { display_name: "Lootera" }, payment_intent_data: { metadata: { app: APP, kind: "donation", donation_id: d.id }, statement_descriptor_suffix: "LOOTERA" }, line_items: [{ quantity: 1, price_data: { currency: cur.toLowerCase(), unit_amount: cents, product_data: { name: "Donation to Lootera" } } }], success_url: `${site()}/donate?thanks=1`, cancel_url: `${site()}/donate` }, { idempotencyKey: `donation_${d.id}` });
  await q(`UPDATE donations SET stripe_session_id=$2 WHERE id=$1`, [d.id, s.id]);
  return s.url!;
}
async function settleDonation(s: Stripe.Checkout.Session) {
  if (s.payment_status !== "paid") return;
  const d = await tx(async (c) => {
    const d = await one<{ id: string; amount_cents: number; currency: string; user_id: string | null }>(`UPDATE donations SET status='paid', paid_at=now(), stripe_payment_intent_id=$2 WHERE id=$1 AND status='open' AND amount_cents=$3 RETURNING *`, [s.metadata!.donation_id, String(s.payment_intent), s.amount_total], c);
    if (d) await q(`INSERT INTO ledger_entries (account, owner_id, amount_cents, currency, ref) VALUES ('donation',NULL,$1,$2,$3)`, [d.amount_cents, d.currency, `donation:${d.id}`], c);
    return d;
  });
  const to = s.customer_details?.email;
  if (d && to) await sendMail(to, "donation", { subject: "Thank you for supporting Lootera", heading: "Thank you", intro: "Your donation arrived. It goes to running and improving the marketplace.", total: ["Donation", money(d.amount_cents, d.currency)], rows: [["Reference", d.id.slice(0, 8)]] }, { dedupe: `donation:${d.id}` });
}
async function chargeback(d: Stripe.Dispute, closed: boolean) {
  const intent = typeof d.payment_intent === "string" ? d.payment_intent : d.payment_intent?.id;
  const orders = await q<Order>(`SELECT o.* FROM orders o JOIN checkouts c ON c.id=o.checkout_id WHERE c.stripe_payment_intent_id=$1`, [intent]);
  // Not a Lootera payment: another website on the same Stripe account.
  if (!orders.length && !(await one(`SELECT 1 FROM donations WHERE stripe_payment_intent_id=$1`, [intent]))) return;
  await audit(null, closed ? "chargeback.closed" : "chargeback.opened", ["payment", intent ?? ""], { amount_cents: d.amount, status: d.status });
  if (!closed) {
    await tx(async (c) => {
      for (const o of orders) if (["paid", "delivered"].includes(o.status)) {
        await move(c, o, "disputed", null, "Card payment disputed with the bank");
        await q(`INSERT INTO disputes (order_id, opened_by, reason, category, status) VALUES ($1,$2,'The buyer disputed this payment with their bank.','chargeback','under_review') ON CONFLICT (order_id) DO NOTHING`, [o.id, o.buyer_id], c);
      }
      // Completed but not yet paid out: park it where only staff can restart it.
      await q(`UPDATE orders SET release_state='held', release_error='Chargeback open' WHERE id = ANY($1) AND release_state IN ('eligible','failed')`, [orders.map((o) => o.id)], c);
    });
  } else if (d.status === "lost" && orders.length) await tx(async (c) => { await ledger(c, orders[0], "chargeback", null, -d.amount, d.id); });
}
export async function handleStripeEvent(e: Stripe.Event) {
  if (e.type.startsWith("checkout.session.") && (e.data.object as Stripe.Checkout.Session).metadata?.app !== APP) return "ignored";
  // Claim or re-claim: an event only counts as done once processed_at is set.
  await q(`INSERT INTO stripe_events (id, type, payload) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`, [e.id, e.type, { object: (e.data.object as { id?: string }).id ?? null }]);
  if (await one(`SELECT 1 FROM stripe_events WHERE id=$1 AND processed_at IS NOT NULL`, [e.id])) return "duplicate";
  switch (e.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded": {
      const s = e.data.object;
      if (s.metadata?.kind === "donation") await settleDonation(s); else await settleCheckout(s);
      break;
    }
    case "checkout.session.async_payment_failed":
    case "checkout.session.expired": {
      const s = e.data.object;
      if (s.metadata?.checkout_id) await expireCheckout(s.metadata.checkout_id, e.type.endsWith("failed") ? "failed" : "expired");
      break;
    }
    case "account.updated": await syncAccount(e.data.object); break;
    case "charge.dispute.created": await chargeback(e.data.object, false); break;
    case "charge.dispute.closed": await chargeback(e.data.object, true); break;
  }
  await q(`UPDATE stripe_events SET processed_at=now() WHERE id=$1`, [e.id]);
  return "processed";
}
export async function syncAccount(a: Pick<Stripe.Account, "id" | "payouts_enabled" | "requirements" | "capabilities">) {
  const ready = !!a.payouts_enabled && a.capabilities?.transfers === "active";
  const r = await one<{ user_id: string; was: boolean }>(`UPDATE seller_profiles sp SET payouts_enabled=$2, stripe_requirements=$3 FROM (SELECT user_id, payouts_enabled was FROM seller_profiles WHERE stripe_account_id=$1) old WHERE sp.user_id=old.user_id RETURNING sp.user_id, old.was`, [a.id, ready, JSON.stringify(a.requirements?.currently_due ?? [])]);
  if (r && !r.was && ready) await notify(r.user_id, "account", "Payouts are ready", "Stripe verified your payout account.", "/sell/payouts");
}
export async function connectLink(user: { id: string; email: string }) {
  const sp = (await one<{ stripe_account_id: string | null; country: string | null }>(`SELECT sp.stripe_account_id, (SELECT country FROM seller_applications a WHERE a.user_id=sp.user_id AND status='approved' ORDER BY created_at DESC LIMIT 1) country FROM seller_profiles sp WHERE sp.user_id=$1 AND sp.status='approved'`, [user.id]));
  if (!sp) throw new UserError("Your seller account must be approved first.");
  let id = sp.stripe_account_id;
  if (!id) {
    id = (await stripe().accounts.create({ type: "express", email: user.email, country: sp.country ?? undefined, capabilities: { transfers: { requested: true } }, metadata: { user_id: user.id } }, { idempotencyKey: `account_${user.id}` })).id;
    await q(`UPDATE seller_profiles SET stripe_account_id=$2 WHERE user_id=$1 AND stripe_account_id IS NULL`, [user.id, id]);
  }
  return (await stripe().accountLinks.create({ account: id, type: "account_onboarding", refresh_url: `${site()}/sell/payouts?refresh=1`, return_url: `${site()}/sell/payouts?returned=1` })).url;
}

/** Scheduled work. Each part is independent so one failure does not stop the rest. */
export async function runJobs() {
  const out: Record<string, number | string> = {};
  const job = async (name: string, fn: () => Promise<number>) => { try { out[name] = await fn(); } catch (e) { out[name] = "error: " + (e as Error).message; } };
  await job("expired_checkouts", async () => {
    const due = await q<{ id: string; stripe_session_id: string | null }>(`SELECT id, stripe_session_id FROM checkouts WHERE status='open' AND expires_at < now() LIMIT 100`);
    for (const d of due) await closeSession(d);
    return due.length;
  });
  await job("expired_direct", expireDirect);
  await job("auto_confirmed", async () => {
    const due = await q<{ id: string }>(`SELECT id FROM orders WHERE status='delivered' AND confirm_by < now() LIMIT 200`);
    for (const d of due) await confirmOrder(d.id, null).catch(() => {});
    return due.length;
  });
  await job("released", async () => {
    // A worker that died mid-transfer leaves 'transferring'; the idempotency key makes retrying it safe.
    await q(`UPDATE orders SET release_state='failed', release_error='Interrupted, retrying' WHERE release_state='transferring' AND completed_at < now() - interval '1 hour'`);
    let n = 0;
    for (const d of await q<{ id: string }>(`SELECT id FROM orders WHERE status='completed' AND release_state IN ('eligible','failed') LIMIT 200`)) if (await releaseOrder(d.id)) n++;
    return n;
  });
  await job("emails", async () => (await import("./email")).retryMail());
  await job("cleanup", async () => (await q(`WITH a AS (DELETE FROM rate_limits WHERE resets_at < now() - interval '1 day' RETURNING 1), b AS (DELETE FROM email_codes WHERE created_at < now() - interval '7 days' RETURNING 1), s AS (DELETE FROM sessions WHERE expires_at < now() - interval '30 days' RETURNING 1) SELECT (SELECT count(*) FROM a) + (SELECT count(*) FROM b) + (SELECT count(*) FROM s) n`))[0].n);
  return out;
}
