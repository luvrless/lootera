import { randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { one, q } from "../src/server/db";
import { cancelDirect, confirmPayment, expireDirect, markPaid, orderPayTo, placeDirectOrders, rejectPayment, savePayMethods, sellerPayMethods } from "../src/server/direct";
import { confirmOrder, deliverOrder, openDispute, readDelivery, refundOrder, resolveDispute, runJobs, sellerCancel, type Order } from "../src/server/orders";
import { parsePayMethods, payLink } from "../src/lib/pay";
import { cart, listing, seller, user } from "./helpers";
const NONE = { paypal: "", revolut: "", wise: "" }, staff = { id: "", role: "founder" };
beforeEach(async () => { (globalThis as { __stripe?: unknown }).__stripe = undefined; staff.id = (await user()).id; });
const get = async (n: number) => (await one<Order>(`SELECT * FROM orders WHERE number=$1`, [n]))!;
const stock = async (id: string) => (await one<{ stock: number }>(`SELECT stock FROM listings WHERE id=$1`, [id]))!.stock;
async function placed(o: Parameters<typeof listing>[1] = {}, qty = 1) {
  const s = await seller(false), b = await user(); await savePayMethods(s, { ...NONE, paypal: "paypal.me/ShopName" });
  const l = await listing(s.id, o); await cart(b.id, l, qty); const [n] = await placeDirectOrders(b, randomUUID());
  return { s, b, l, n, o: await get(n) };
}
describe("payment details", () => {
  it("accepts names and official links only", () => {
    expect(parsePayMethods({ ...NONE, paypal: "https://www.paypal.me/Shop1", revolut: "@shop1", wise: "wise.com/pay/me/shop1" })).toEqual([{ kind: "paypal", value: "Shop1" }, { kind: "revolut", value: "shop1" }, { kind: "wise", value: "shop1" }]);
    for (const bad of ["https://evil.test/paypal.me/x", "javascript:alert(1)", "a/b", "x?y=1", "a@b.test"]) expect(typeof parsePayMethods({ ...NONE, paypal: bad })).toBe("string");
    expect(typeof parsePayMethods({ ...NONE, wise: "DE89370400440532013000" })).toBe("string");
    expect(payLink({ kind: "paypal", value: "Shop1" }, 1250, "EUR")).toBe("https://www.paypal.com/paypalme/Shop1/12.50EUR");
  });
  it("stores them encrypted, tells the seller and keeps values out of the audit log", async () => {
    const s = await seller(); await savePayMethods(s, { ...NONE, wise: "privatename" });
    expect((await one<{ e: string }>(`SELECT pay_methods_enc e FROM seller_profiles WHERE user_id=$1`, [s.id]))!.e).not.toMatch(/privatename/);
    expect(await sellerPayMethods(s.id)).toEqual([{ kind: "wise", value: "privatename" }]);
    expect(JSON.stringify(await q(`SELECT * FROM audit_log WHERE target_id=$1`, [s.id]))).not.toMatch(/privatename/);
    expect(await q(`SELECT 1 FROM email_log WHERE user_id=$1 AND template='pay_methods'`, [s.id])).toHaveLength(1);
  });
});
describe("direct orders", () => {
  it("charges no fee, reserves stock and never releases goods before the seller confirms", async () => {
    const { s, b, l, o } = await placed({ instant: true, price: 1000 }, 2);
    expect([o.total_cents, o.surcharge_cents, o.pay_via, o.status]).toEqual([2000, 0, "direct", "pending_payment"]); expect(await stock(l)).toBe(3); expect(orderPayTo(o)[0].value).toBe("ShopName");
    expect(await q(`SELECT 1 FROM cart_items WHERE user_id=$1`, [b.id])).toHaveLength(0);
    await markPaid(b.id, o.id, "paypal", "TX1"); expect(readDelivery(await get(o.number))).toBeNull();
    await expect(confirmPayment(b.id, o.id)).rejects.toThrow(/not found/); await expect(confirmPayment((await seller()).id, o.id)).rejects.toThrow(/not found/);
    await confirmPayment(s.id, o.id); const d = await get(o.number); expect(d.status).toBe("delivered"); expect(readDelivery(d)).toMatch(/CODE-/);
    await expect(confirmPayment(s.id, o.id)).rejects.toThrow(/no longer waiting/);
  });
  it("never books, transfers or refunds money Lootera did not receive", async () => {
    const { s, b, o } = await placed(); await markPaid(b.id, o.id, "paypal", ""); await confirmPayment(s.id, o.id); await expect(refundOrder(o.id, 100, "x", null)).rejects.toThrow(/directly/);
    await deliverOrder(s.id, o.id, "here it is"); await confirmOrder(o.id, b.id); await runJobs(); const d = await get(o.number);
    expect([d.status, d.release_state, d.stripe_transfer_id]).toEqual(["completed", "none", null]); expect(await q(`SELECT 1 FROM ledger_entries WHERE order_id=$1`, [o.id])).toHaveLength(0);
  });
  it("needs seller details, a real method and an unpaid order limit", async () => {
    const s = await seller(), b = await user(), l = await listing(s.id); await cart(b.id, l); await expect(placeDirectOrders(b, randomUUID())).rejects.toThrow(/payment details/); expect(await stock(l)).toBe(5);
    const p = await placed(); await expect(markPaid(p.b.id, p.o.id, "revolut", "")).rejects.toThrow(/how you paid/); await expect(markPaid(p.s.id, p.o.id, "paypal", "")).rejects.toThrow(/not found/);
  });
  it("frees unpaid stock but never closes an order marked as paid", async () => {
    const a = await placed({ instant: true }), c = await placed(); await markPaid(c.b.id, c.o.id, "paypal", ""); await q(`UPDATE orders SET pay_by=now()-interval '1 minute' WHERE id=ANY($1)`, [[a.o.id, c.o.id]]);
    await expireDirect(); expect((await get(a.n)).status).toBe("cancelled"); expect(await stock(a.l)).toBe(5); expect(await q(`SELECT 1 FROM stock_items WHERE listing_id=$1 AND order_id IS NOT NULL`, [a.l])).toHaveLength(0); expect((await get(c.n)).status).toBe("pending_payment");
  });
  it("lets the buyer escalate when a payment is denied, and staff decide", async () => {
    const { s, b, l, o } = await placed(); await expect(openDispute(b.id, o.id, "other", "I paid but nothing happened at all")).rejects.toThrow(/until the order/);
    await markPaid(b.id, o.id, "paypal", ""); await expect(cancelDirect(b.id, o.id, "buyer")).rejects.toThrow(/marked this as paid/); await rejectPayment(s.id, o.id, "Nothing arrived");
    const d = await openDispute(b.id, o.id, "other", "I paid but the seller denies it"); await expect(resolveDispute(staff, d, "split", 100, "Split it between them")).rejects.toThrow(/cannot be split/);
    await resolveDispute(staff, d, "buyer", 0, "The proof of payment is clear"); expect((await get(o.number)).status).toBe("cancelled"); expect(await stock(l)).toBe(5);
  });
  it("lets either side cancel in the right moments", async () => {
    const a = await placed(); await cancelDirect(a.b.id, a.o.id, "buyer"); expect((await get(a.n)).status).toBe("cancelled");
    const c = await placed(); await markPaid(c.b.id, c.o.id, "paypal", ""); await confirmPayment(c.s.id, c.o.id); await sellerCancel(c.s.id, c.o.id, "Sold out"); expect((await get(c.n)).status).toBe("cancelled"); expect(await stock(c.l)).toBe(5);
  });
  it("closes when switched off", async () => {
    const { clearSettingsCache } = await import("../src/server/settings"), s = await seller(), b = await user(); await savePayMethods(s, { ...NONE, revolut: "shopname" }); await cart(b.id, await listing(s.id));
    await q(`UPDATE platform_settings SET value='false' WHERE key='direct_payments'`); clearSettingsCache();
    try { await expect(placeDirectOrders(b, randomUUID())).rejects.toThrow(/switched off/); } finally { await q(`UPDATE platform_settings SET value='true' WHERE key='direct_payments'`); clearSettingsCache(); }
  });
});
