import { randomUUID } from "node:crypto";
import { one, q } from "../src/server/db";
import { setStripeForTests } from "../src/server/stripe";
import { seal } from "../src/server/crypto";
let n = 0;
export async function user(extra: Record<string, unknown> = {}) {
  const name = `u${Date.now().toString(36)}${n++}`;
  const u = (await one<{ id: string; username: string; email: string }>(`INSERT INTO users (username,email,password_hash,email_verified_at) VALUES ($1,$2,'x',now()) RETURNING id,username,email`, [name, `${name}@example.test`]))!;
  for (const [k, v] of Object.entries(extra)) await q(`UPDATE users SET ${k}=$2 WHERE id=$1`, [u.id, v]);
  return { ...u, role: "customer", can_message: true };
}
export async function seller(payouts = true) {
  const u = await user();
  await q(`INSERT INTO seller_profiles (user_id,status,display_name,stripe_account_id,payouts_enabled) VALUES ($1,'approved',$2,$3,$4)`, [u.id, u.username, payouts ? `acct_${u.username}` : null, payouts]);
  return u;
}
export async function listing(sellerId: string, o: { price?: number; stock?: number; instant?: boolean } = {}) {
  const cat = (await one<{ id: string }>(`SELECT id FROM categories WHERE slug='steam-items'`))!;
  const l = (await one<{ id: string }>(`INSERT INTO listings (seller_id,category_id,title,description,price_cents,stock,status,delivery) VALUES ($1,$2,'Test product','A test product',$3,$4,'active',$5) RETURNING id`, [sellerId, cat.id, o.price ?? 1000, o.stock ?? 5, o.instant ? "instant" : "manual"]))!;
  if (o.instant) for (let i = 0; i < (o.stock ?? 5); i++) await q(`INSERT INTO stock_items (listing_id,payload_enc) VALUES ($1,$2)`, [l.id, seal(`CODE-${i}`, "stock")]);
  return l.id;
}
export const cart = (userId: string, listingId: string, qty = 1) => q(`INSERT INTO cart_items (user_id,listing_id,quantity) VALUES ($1,$2,$3)`, [userId, listingId, qty]);
export function fakeStripe() {
  const calls: Record<string, unknown[]> = { refunds: [], transfers: [], sessions: [] };
  const seen = new Map<string, unknown>();
  const idem = (kind: string, id: string) => async (body: unknown, opts?: { idempotencyKey?: string }) => {
    const k = `${kind}:${opts?.idempotencyKey}`;
    if (opts?.idempotencyKey && seen.has(k)) return seen.get(k);
    calls[kind].push(body);
    const r = { id: `${id}_${randomUUID()}`, url: "https://checkout.stripe.test/x" };
    seen.set(k, r); return r;
  };
  const state = { failTransfers: false };
  setStripeForTests({
    checkout: { sessions: { create: idem("sessions", "cs"), expire: async () => ({}), retrieve: async () => ({ status: "expired" }) } },
    refunds: { create: idem("refunds", "re") },
    transfers: { create: async (b: unknown, o: { idempotencyKey: string }) => { if (state.failTransfers) throw new Error("insufficient funds"); return idem("transfers", "tr")(b, o); } },
    paymentIntents: { retrieve: async (id: string) => ({ id, latest_charge: { id: `ch_${id}`, balance_transaction: { id: `txn_${id}`, fee: 55, currency: "eur" } } }) },
  });
  return { calls, state };
}
export async function pay(checkoutId: string) {
  const { settleCheckout } = await import("../src/server/orders");
  const c = (await one<{ total_cents: number }>(`SELECT total_cents FROM checkouts WHERE id=$1`, [checkoutId]))!;
  await settleCheckout({ metadata: { checkout_id: checkoutId }, amount_total: c.total_cents, currency: "eur", payment_intent: `pi_${checkoutId}`, payment_status: "paid" });
}
export async function balanced(orderId: string) {
  const r = (await one<{ inn: number; out: number }>(`SELECT COALESCE(sum(amount_cents) FILTER (WHERE account IN ('customer_payment','refund')),0) inn, COALESCE(sum(amount_cents) FILTER (WHERE account IN ('seller_earnings','platform_fee')),0) out FROM ledger_entries WHERE order_id=$1`, [orderId]))!;
  return r;
}
