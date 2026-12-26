import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { one, q } from "../src/server/db";
import { confirmOrder, deliverOrder, handleStripeEvent, openDispute, readDelivery, refundOrder, releaseOrder, reserveCheckout, resolveDispute, runJobs, sellerCancel, startCheckout, type Order } from "../src/server/orders";
import { balanced, cart, fakeStripe, listing, pay, seller, user } from "./helpers";
let S: ReturnType<typeof fakeStripe>;
beforeEach(() => { S = fakeStripe(); });
const order = async (checkoutId: string) => (await one<Order>(`SELECT * FROM orders WHERE checkout_id=$1`, [checkoutId]))!;
async function bought(o: Parameters<typeof listing>[1] = {}, qty = 1, payouts = true) {
  const s = await seller(payouts), b = await user(), l = await listing(s.id, o);
  await cart(b.id, l, qty);
  const c = await reserveCheckout(b.id, randomUUID());
  await pay(c);
  return { s, b, l, c, o: await order(c) };
}
describe("checkout", () => {
  it("ignores payments that belong to another website on the same Stripe account", async () => {
    const id = randomUUID(), pi = `pi_${id}`, ev = (type: string, object: object) => ({ id: `evt_${randomUUID()}`, type, data: { object } }) as never;
    for (const metadata of [{}, { checkout_id: id }, { app: "other", checkout_id: id }]) expect(await handleStripeEvent(ev("checkout.session.completed", { id: "cs", metadata, payment_status: "paid", payment_intent: pi }))).toBe("ignored");
    await handleStripeEvent(ev("charge.dispute.created", { id: "dp", payment_intent: pi, amount: 500, status: "needs_response" }));
    expect(await q(`SELECT 1 FROM audit_log WHERE target_id=$1`, [pi])).toHaveLength(0);
  });
  it("marks its own payments and settles them from the event", async () => {
    const s = await seller(), b = await user(), l = await listing(s.id); await cart(b.id, l); await startCheckout(b, randomUUID());
    const sent = S.calls.sessions[0] as { metadata: { app: string; checkout_id: string } }; expect(sent.metadata.app).toBe("lootera");
    const c = sent.metadata.checkout_id, { total_cents } = (await one<{ total_cents: number }>(`SELECT total_cents FROM checkouts WHERE id=$1`, [c]))!;
    expect(await handleStripeEvent({ id: `evt_${randomUUID()}`, type: "checkout.session.completed", data: { object: { ...sent, amount_total: total_cents, currency: "eur", payment_intent: `pi_${c}`, payment_status: "paid" } } } as never)).toBe("processed");
    expect((await order(c)).status).not.toBe("pending_payment");
  });
  it("keeps payments closed until both Stripe values are set", async () => {
    const { paymentsReady, stripe } = await vi.importActual<typeof import("../src/server/stripe")>("../src/server/stripe");
    const g = globalThis as { __stripe?: unknown }, old = g.__stripe; g.__stripe = undefined;
    try {
      process.env.STRIPE_SECRET_KEY = "sk_test_x"; expect(paymentsReady()).toBe(false); expect(() => stripe()).toThrow(/not switched on/);
      process.env.STRIPE_WEBHOOK_SECRET = "whsec_x"; expect(paymentsReady()).toBe(true);
    } finally { delete process.env.STRIPE_SECRET_KEY; delete process.env.STRIPE_WEBHOOK_SECRET; g.__stripe = old; }
  });
  it("charges listing price plus 20% and pays the seller the full price", async () => {
    const { o, s } = await bought({ price: 1000 }, 2);
    expect([o.listing_cents, o.surcharge_cents, o.total_cents]).toEqual([2000, 400, 2400]);
    await deliverOrder(s.id, o.id, "here you go"); await confirmOrder(o.id, o.buyer_id);
    expect(S.calls.transfers).toHaveLength(1);
    expect(S.calls.transfers[0]).toMatchObject({ amount: 2000, destination: `acct_${s.username}` });
    expect(await balanced(o.id)).toEqual({ inn: 2400, out: 2400 });
  });
  it("never oversells when many buyers race for the last unit", async () => {
    const s = await seller(), l = await listing(s.id, { stock: 1 });
    const buyers = await Promise.all(Array.from({ length: 6 }, () => user()));
    for (const b of buyers) await cart(b.id, l);
    const r = await Promise.allSettled(buyers.map((b) => reserveCheckout(b.id, randomUUID())));
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect((await one(`SELECT stock FROM listings WHERE id=$1`, [l])).stock).toBe(0);
  });
  it("treats a double submit as one checkout", async () => {
    const s = await seller(), b = await user(), l = await listing(s.id); await cart(b.id, l);
    const k = randomUUID();
    const [a, c] = await Promise.all([reserveCheckout(b.id, k), reserveCheckout(b.id, k)]);
    expect(a).toBe(c); expect((await one(`SELECT stock FROM listings WHERE id=$1`, [l])).stock).toBe(4);
  });
  it("blocks own products and suspended sellers", async () => {
    const s = await seller(), b = await user(), l = await listing(s.id);
    await cart(s.id, l); await expect(reserveCheckout(s.id, randomUUID())).rejects.toThrow(/your own/);
    await cart(b.id, l); await q(`UPDATE users SET status='suspended' WHERE id=$1`, [s.id]);
    await expect(reserveCheckout(b.id, randomUUID())).rejects.toThrow(/no longer available/);
  });
  it("ignores repeated payment events", async () => {
    const { c, o } = await bought(); await pay(c); await pay(c);
    expect((await q(`SELECT 1 FROM ledger_entries WHERE order_id=$1 AND account='customer_payment'`, [o.id]))).toHaveLength(1);
    expect((await q(`SELECT 1 FROM email_log WHERE dedupe_key=$1`, [`receipt:${c}`]))).toHaveLength(1);
  });
  it("rejects a payment whose amount differs", async () => {
    const { settleCheckout } = await import("../src/server/orders");
    const s = await seller(), b = await user(), l = await listing(s.id); await cart(b.id, l);
    const c = await reserveCheckout(b.id, randomUUID());
    await expect(settleCheckout({ metadata: { checkout_id: c }, amount_total: 1, currency: "eur", payment_intent: "pi_x", payment_status: "paid" })).rejects.toThrow(/does not match/);
    expect((await order(c)).status).toBe("pending_payment");
  });
  it("releases stock on expiry and refunds a payment that lands afterwards", async () => {
    const s = await seller(), b = await user(), l = await listing(s.id); await cart(b.id, l, 2);
    await startCheckout(b, randomUUID());
    const c = (await one(`SELECT id FROM checkouts WHERE buyer_id=$1`, [b.id])).id;
    const ev = { id: `evt_${randomUUID()}`, type: "checkout.session.expired", data: { object: { id: "cs", metadata: { app: "lootera", checkout_id: c } } } } as never;
    expect(await handleStripeEvent(ev)).toBe("processed"); expect(await handleStripeEvent(ev)).toBe("duplicate");
    expect((await one(`SELECT stock FROM listings WHERE id=$1`, [l])).stock).toBe(5);
    await pay(c);
    expect(S.calls.refunds).toHaveLength(1); expect((await order(c)).status).toBe("cancelled");
  });
});
describe("delivery", () => {
  it("delivers instant stock once, to one order each, encrypted at rest", async () => {
    const s = await seller(), l = await listing(s.id, { instant: true, stock: 2 }), a = await user(), b = await user();
    await cart(a.id, l); await cart(b.id, l);
    const c1 = await reserveCheckout(a.id, randomUUID()), c2 = await reserveCheckout(b.id, randomUUID());
    expect(readDelivery(await order(c1))).toBeNull();
    await pay(c1); await pay(c2);
    const [x, y] = [await order(c1), await order(c2)];
    expect(x.status).toBe("delivered"); expect(x.delivery_enc).not.toContain("CODE");
    expect(new Set([readDelivery(x), readDelivery(y)])).toEqual(new Set(["CODE-0", "CODE-1"]));
  });
  it("only lets the seller deliver and the buyer confirm", async () => {
    const { o, s, b } = await bought(); const other = await seller();
    await expect(deliverOrder(other.id, o.id, "mine now")).rejects.toThrow(/not found/);
    await deliverOrder(s.id, o.id, "code"); await expect(confirmOrder(o.id, other.id)).rejects.toThrow(/not found/);
    await confirmOrder(o.id, b.id); await expect(confirmOrder(o.id, b.id)).rejects.toThrow();
  });
  it("confirms automatically only after the review period", async () => {
    const { o, s } = await bought(); await deliverOrder(s.id, o.id, "code"); await runJobs();
    expect((await order(o.checkout_id)).status).toBe("delivered");
    await q(`UPDATE orders SET confirm_by=now()-interval '1 minute' WHERE id=$1`, [o.id]); await runJobs();
    expect((await order(o.checkout_id)).status).toBe("completed");
  });
});
describe("disputes and refunds", () => {
  it("holds the money and refunds in full for the buyer", async () => {
    const { o, s, b } = await bought(); await deliverOrder(s.id, o.id, "bad code");
    const d = await openDispute(b.id, o.id, "not_working", "The code was already used by someone else.");
    await expect(confirmOrder(o.id, b.id)).rejects.toThrow(); expect(await releaseOrder(o.id)).toBe(false);
    await resolveDispute({ id: (await user()).id, role: "founder" }, d, "buyer", 0, "The code was proven to be used.");
    expect((await order(o.checkout_id)).status).toBe("refunded"); expect(S.calls.transfers).toHaveLength(0);
    expect(await balanced(o.id)).toEqual({ inn: 0, out: 0 });
  });
  it("splits a partial refund and pays the seller the rest", async () => {
    const { o, s, b } = await bought({ price: 1000 }); await deliverOrder(s.id, o.id, "half");
    const d = await openDispute(b.id, o.id, "not_as_described", "Only half of the items were delivered.");
    await resolveDispute({ id: (await user()).id, role: "founder" }, d, "split", 600, "Half was delivered, half refunded.");
    expect(S.calls.transfers[0]).toMatchObject({ amount: 500 }); expect(await balanced(o.id)).toEqual({ inn: 600, out: 600 });
  });
  it("will not refund twice or after payout, and staff cannot judge their own order", async () => {
    const { o, s, b } = await bought(); await sellerCancel(s.id, o.id, "Out of stock");
    await expect(refundOrder(o.id, 1, "again", null)).rejects.toThrow(); expect(S.calls.refunds).toHaveLength(1);
    const p = await bought(); await deliverOrder(p.s.id, p.o.id, "ok"); await confirmOrder(p.o.id, p.b.id);
    await expect(refundOrder(p.o.id, 100, "late", null)).rejects.toThrow(/already been paid/);
    const x = await bought(); await deliverOrder(x.s.id, x.o.id, "ok"); const d = await openDispute(x.b.id, x.o.id, "other", "Something is wrong with this order.");
    await expect(resolveDispute({ id: x.b.id, role: "founder" }, d, "buyer", 0, "I decide for myself.")).rejects.toThrow(/part of this order/);
    void b;
  });
  it("retries a failed transfer without paying twice, and waits for payout setup", async () => {
    const { o, s, b } = await bought(); S.state.failTransfers = true; await deliverOrder(s.id, o.id, "ok"); await confirmOrder(o.id, b.id);
    expect((await order(o.checkout_id)).release_state).toBe("failed");
    S.state.failTransfers = false; await runJobs(); await runJobs();
    expect(S.calls.transfers).toHaveLength(1);
    const w = await bought({}, 1, false); await deliverOrder(w.s.id, w.o.id, "ok"); await confirmOrder(w.o.id, w.b.id); await runJobs();
    expect((await order(w.o.checkout_id)).release_state).toBe("eligible");
  });
  it("keeps the ledger append-only", async () => {
    await expect(q(`UPDATE ledger_entries SET amount_cents=0`)).rejects.toThrow(/append-only/);
    await expect(q(`DELETE FROM audit_log`)).rejects.toThrow();
  });
});
