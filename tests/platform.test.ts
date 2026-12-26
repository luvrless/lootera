import { randomUUID } from "node:crypto";
import sharp from "sharp";
import Stripe from "stripe";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ALL_PERMISSIONS } from "../src/lib/permissions";
import { assignRole, csvCell, deleteRole, moderate, moderateListing, queues, saveCategory, saveRole, saveSettings, totals, type Staff } from "../src/server/admin";
import { aiMessages, answer, beginTurn, callTool, convFor, knowledge, toolsFor } from "../src/server/ai";
import { one, q } from "../src/server/db";
import { open } from "../src/server/crypto";
import { canAccess, saveUpload } from "../src/server/files";
import { readDelivery, reserveCheckout, type Order } from "../src/server/orders";
import { addStock, ageOn, apply, clearStock, reviewApplication, saveListing } from "../src/server/sellers";
import type { User } from "../src/server/session";
import { settings } from "../src/server/settings";
import { closeTicket, createTicket, memberReply, staffReply, ticketFor, ticketMessages } from "../src/server/support";
import { cart, fakeStripe, listing, pay, seller, user } from "./helpers";
beforeEach(() => { fakeStripe(); }); afterEach(() => { vi.unstubAllGlobals(); });
const as = (u: { id: string; username: string }, o: Partial<User> = {}) => ({ role: "customer", status: "active", permissions: [], seller_status: null, ...u, ...o }) as unknown as User;
const boss = async (): Promise<Staff> => ({ id: (await user()).id, role: "founder", status: "active", permissions: [] });
const APP = { name: "Jamie Example", birth: "1995-05-05", country: "DE", guardian: "", experience: "", products: "Trading cards and game items", intro: "I have traded items for several years.", extra: "", agree: true };
const cat = async (s: string) => (await one<{ id: string }>(`SELECT id FROM categories WHERE slug=$1`, [s]))!.id;
describe("selling", () => {
  it("goes from application to an instant delivery the buyer can read", async () => {
    const s = await user(), b = await user(), f = await boss(); const id = await apply(s, APP);
    expect((await one<{ legal_name_enc: string }>(`SELECT legal_name_enc FROM seller_applications WHERE id=$1`, [id]))!.legal_name_enc).not.toContain("Jamie");
    await expect(apply(s, APP)).rejects.toThrow(/in review/); await reviewApplication(f, id, "approved", "", ""); await q(`UPDATE seller_profiles SET stripe_account_id=$2, payouts_enabled=true WHERE user_id=$1`, [s.id, `acct_${s.username}`]);
    const l = await saveListing(s.id, null, { category: await cat("steam-gift-cards"), title: "Wallet code for testing", description: "A code that is delivered at once.", price: 1000, stock: 0, delivery: "instant", minutes: 0, instructions: "", attributes: {}, images: [], publish: true } as never);
    await addStock(s.id, l, "AAA-111\nBBB-222"); await expect(addStock(s.id, l, "X\nX")).rejects.toThrow(/repeated/);
    await cart(b.id, l); const c = await reserveCheckout(b.id, randomUUID()); await pay(c); const o = (await one<Order>(`SELECT * FROM orders WHERE checkout_id=$1`, [c]))!;
    expect(o.status).toBe("delivered"); expect(["AAA-111", "BBB-222"]).toContain(readDelivery(o)); expect(await clearStock(s.id, l)).toBe(1);
  });
  it("checks age and guardians", async () => {
    expect(ageOn("2010-12-26", new Date("2026-12-26T12:00:00Z"))).toBe(16); expect(ageOn("2010-12-27", new Date("2026-12-26T12:00:00Z"))).toBe(15); expect(() => ageOn("2001-02-30")).toThrow();
    const y = new Date().getUTCFullYear(); await expect(apply(await user(), { ...APP, birth: `${y - 12}-01-01` })).rejects.toThrow(/at least 16/); await expect(apply(await user(), { ...APP, birth: `${y - 17}-01-01` })).rejects.toThrow(/guardian/);
  });
  it("blocks listings with forbidden phrases", async () => { const s = await seller(); await expect(saveListing(s.id, null, { category: await cat("steam-items"), title: "Stolen things cheap", description: "A long enough description here.", price: 500, stock: 1, delivery: "manual", minutes: 60, instructions: "", attributes: {}, images: [], publish: true } as never)).rejects.toThrow(); });
  it("does not let one seller touch another's stock", async () => { const a = await seller(), b = await seller(), l = await listing(a.id, { instant: true, stock: 1 }); await expect(addStock(b.id, l, "Z")).rejects.toThrow(/not found/); await expect(clearStock(b.id, l)).rejects.toThrow(/not found/); });
});
describe("files", () => {
  it("re-encodes images, rejects disguised ones and guards private files", async () => {
    const s = await seller(), b = await user(), x = await user(), l = await listing(s.id); await cart(b.id, l); await pay(await reserveCheckout(b.id, randomUUID())); const conv = (await one<{ id: string }>(`SELECT id FROM conversations WHERE buyer_id=$1`, [b.id]))!.id;
    const png = await sharp({ create: { width: 20, height: 20, channels: 3, background: "#123456" } }).withExif({ IFD0: { Copyright: "secret-place" } }).png().toBuffer(); const id = await saveUpload(as(b), "conversation", conv, png); const f = (await one<{ mime: string; bytes: Buffer }>(`SELECT mime, bytes FROM files WHERE id=$1`, [id]))!; expect(f.mime).toBe("image/webp"); expect(f.bytes.includes("secret-place")).toBe(false);
    await expect(saveUpload(as(b), "public", null, Buffer.from("<svg onload=alert(1)>"))).rejects.toThrow(/JPG/); await expect(saveUpload(as(x), "conversation", conv, png)).rejects.toThrow(/cannot attach/);
    expect(await canAccess(as(s), "conversation", conv)).toBe(true); expect(await canAccess(as(x), "conversation", conv)).toBe(false); expect(await canAccess(as(x, { permissions: ["disputes.resolve"] }), "conversation", conv)).toBe(false); expect(await canAccess(null, "conversation", conv)).toBe(false);
  });
});
describe("support", () => {
  it("keeps tickets private, hides notes, and emails then erases on close", async () => {
    const u = await user(), x = await user(), st = await boss(); const t = await createTicket(u, "Where is my refund", "payment", "It has been two weeks since the refund."); expect(await ticketFor(x.id, t.token)).toBeNull(); await expect(memberReply(x, t.token, "hello")).rejects.toThrow();
    expect((await one<{ body_enc: string }>(`SELECT body_enc FROM support_messages WHERE ticket_id=$1`, [t.id]))!.body_enc).not.toContain("refund"); await staffReply(st, t.id, "Looks like a bank delay", true); await staffReply(st, t.id, "Banks need up to ten days.", false);
    expect((await ticketMessages(t.id, false)).map((m) => m.body)).not.toContain("Looks like a bank delay"); expect(await ticketMessages(t.id, true)).toHaveLength(3); await closeTicket(st, t.id);
    expect(await q(`SELECT 1 FROM support_messages WHERE ticket_id=$1`, [t.id])).toHaveLength(0); const mail = (await one<{ payload_enc: string | null }>(`SELECT payload_enc FROM email_log WHERE dedupe_key=$1`, [`transcript:${t.id}`]))!; if (mail.payload_enc) { const p = open(mail.payload_enc, "email"); expect(p).toContain("ten days"); expect(p).not.toContain("bank delay"); }
    await expect(closeTicket(st, t.id)).rejects.toThrow(/already closed/);
  });
});
describe("assistant", () => {
  it("only offers founder tools to the real founder in founder scope", () => {
    const u = { id: "x", username: "x" }; const names = (w: User, s: "member" | "founder") => toolsFor(w, s).map(([n]) => n); expect(names(as(u), "founder")).not.toContain("platform_overview"); expect(names(as(u, { role: "founder" }), "member")).not.toContain("recent_audit"); expect(names(as(u, { role: "founder" }), "founder")).toContain("platform_overview"); expect(names(as(u, { permissions: ALL_PERMISSIONS }), "founder")).not.toContain("platform_overview"); expect(names(as(u), "member")).not.toContain("my_sales");
  });
  it("ignores a user id supplied by the model", async () => { const s = await seller(), b = await user(), x = await user(), l = await listing(s.id); await cart(b.id, l); await pay(await reserveCheckout(b.id, randomUUID())); expect(JSON.parse(await callTool(as(b), "member", "my_orders", "{}"))).toHaveLength(1); expect(JSON.parse(await callTool(as(x), "member", "my_orders", JSON.stringify({ user_id: b.id, id: b.id })))).toEqual([]); expect(await callTool(as(b), "member", "recent_audit", "{}")).toContain("Not available"); });
  it("limits help articles by audience", async () => { await q(`INSERT INTO ai_knowledge (slug,title,body,audience) VALUES ('zz','Zebrafish procedure','Internal zebrafish escalation steps','staff') ON CONFLICT DO NOTHING`); expect(await knowledge(as({ id: "x", username: "x" }), "zebrafish procedure")).toHaveLength(0); expect(await knowledge(as({ id: "x", username: "x" }, { permissions: ["ai.manage"] }), "zebrafish procedure")).toHaveLength(1); });
  it("streams, runs a tool, stores one encrypted answer and survives an outage", async () => {
    const u = as(await user()), sse = (...d: object[]) => new Response(d.map((x) => `data: ${JSON.stringify(x)}\n\n`).join("") + "data: [DONE]\n\n"); const sent: string[] = []; let n = 0;
    vi.stubGlobal("fetch", vi.fn(async (_: string, i: RequestInit) => { sent.push(String(i.body)); return n++ === 0 ? sse({ choices: [{ delta: { tool_calls: [{ index: 0, id: "c1", function: { name: "my_orders", arguments: "{" } }] } }] }, { choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: "}" } }] } }] }) : sse({ choices: [{ delta: { content: "You have " } }] }, { choices: [{ delta: { content: "no orders." } }], usage: { total_tokens: 12 } }); }));
    const c = await beginTurn(u, null, "Where is my order?", "member"); let out = ""; for await (const p of answer(u, c)) out += p; expect(out).toBe("You have no orders."); expect(JSON.parse(sent[1]).messages.at(-1)).toMatchObject({ role: "tool", tool_call_id: "c1", content: "[]" });
    const ms = await aiMessages(c.id); expect(ms.map((m) => m.role)).toEqual(["user", "assistant"]); expect((await one<{ body_enc: string }>(`SELECT body_enc FROM ai_messages WHERE conversation_id=$1 LIMIT 1`, [c.id]))!.body_enc).not.toContain("order"); expect(await convFor((await user()).id, c.id)).toBeNull(); await expect(beginTurn(as(await user()), c.id, "hi", "member")).rejects.toThrow(/not found/); await expect(beginTurn(u, null, "hi", "founder")).rejects.toThrow(/Not available/);
    vi.stubGlobal("fetch", vi.fn(async () => new Response("no", { status: 503 }))); vi.spyOn(console, "error").mockImplementation(() => {}); out = ""; for await (const p of answer(u, c)) out += p; expect(out).toContain("could not reach");
  });
});
describe("administration", () => {
  it("lets only the founder create, give and remove roles", async () => {
    const f = await boss(), u = await user(), r = { name: `Night ${randomUUID().slice(0, 6)}`, description: "", color: "#8fcaf0", permissions: ["support.manage", "made.up"] }; const admin: Staff = { id: u.id, role: "customer", status: "active", permissions: ALL_PERMISSIONS };
    await expect(saveRole(admin, null, r)).rejects.toThrow(/founder/); await expect(assignRole(admin, u.username, null)).rejects.toThrow(/founder/); await expect(saveRole({ ...f, status: "suspended" }, null, r)).rejects.toThrow(/founder/);
    const id = await saveRole(f, null, r); expect((await one<{ permissions: string[] }>(`SELECT permissions FROM staff_roles WHERE id=$1`, [id]))!.permissions).toEqual(["support.manage"]); await assignRole(f, u.username, id); await expect(deleteRole(f, id)).rejects.toThrow(/has this role/);
    await expect(moderate(admin, u.id, "suspend", "reason here")).rejects.toThrow(/own account/); await expect(moderate({ ...admin, id: (await user()).id }, u.id, "suspend", "reason here")).rejects.toThrow(/staff accounts/); await assignRole(f, u.username, null); await deleteRole(f, id); expect((await q(`SELECT 1 FROM audit_log WHERE target_id=$1 AND action LIKE 'staff.%'`, [u.id]))).toHaveLength(2);
  });
  it("suspends members, signs them out and tells them why", async () => { const f = await boss(), u = await user(); await q(`INSERT INTO sessions (user_id,token_hash,expires_at) VALUES ($1,$2,now()+interval '1 day')`, [u.id, randomUUID()]); await expect(moderate(f, u.id, "suspend", "")).rejects.toThrow(/reason/); await moderate(f, u.id, "suspend", "Repeated fraud reports"); expect((await one(`SELECT status FROM users WHERE id=$1`, [u.id])).status).toBe("suspended"); expect(await q(`SELECT 1 FROM sessions WHERE user_id=$1 AND revoked_at IS NULL`, [u.id])).toHaveLength(0); expect(await q(`SELECT 1 FROM email_log WHERE user_id=$1 AND template='account_notice'`, [u.id])).toHaveLength(1); });
  it("rejects unsafe settings and records changes", async () => { const f = await boss(); await expect(saveSettings(f, { service_surcharge_bps: -1 })).rejects.toThrow(); await expect(saveSettings(f, { min_seller_age: 12 })).rejects.toThrow(); await expect(saveSettings(f, { platform_name: "x" })).rejects.toThrow(/Unknown/); expect(await saveSettings(f, { announcement: "Hello" })).toBe(1); expect((await settings(true)).announcement).toBe("Hello"); expect(await saveSettings(f, { announcement: "" })).toBe(1); });
  it("manages categories and listings", async () => { const f = await boss(), s = await seller(), l = await listing(s.id); const c = { name: "Test Shelf", slug: "", parent: null, description: "", rules: "", hue: 100, glyph: "gamepad", sort: 0, active: true, allowed: true, seoTitle: "", seoDescription: "" }; await saveCategory(f, null, c); await expect(saveCategory(f, null, c)).rejects.toThrow(/already used/); await expect(moderateListing(f, l, "remove", "")).rejects.toThrow(/reason/); await moderateListing(f, l, "remove", "Breaks the rules"); expect((await one(`SELECT status FROM listings WHERE id=$1`, [l])).status).toBe("removed"); });
  it("stops staff moderating their own listings", async () => { const s = await seller(), l = await listing(s.id); const me: Staff = { id: s.id, role: "customer", status: "active", permissions: ALL_PERMISSIONS }; await expect(moderateListing(me, l, "feature", "")).rejects.toThrow(/your own listing/); expect((await one<{ featured: boolean }>(`SELECT featured FROM listings WHERE id=$1`, [l]))!.featured).toBe(false); });
  it("computes figures and neutralises spreadsheet formulas", async () => { expect((await totals(30)).members).toBeGreaterThan(0); expect(await queues()).toHaveProperty("disputes"); expect(csvCell("=1+1")).toBe("'=1+1"); expect(csvCell('a"b,c')).toBe('"a""b,c"'); expect(csvCell(-5)).toBe("-5"); });
});
describe("stripe webhook", () => {
  it("rejects a forged signature and accepts a signed event once", async () => {
    vi.resetModules(); process.env.STRIPE_WEBHOOK_SECRET = "whsec_test"; const { setStripeForTests } = await import("../src/server/stripe"); const sdk = new Stripe("sk_test_x"); setStripeForTests(sdk); const { POST } = await import("../src/app/api/stripe/webhook/route"); const id = `evt_${randomUUID()}`, body = JSON.stringify({ id, object: "event", type: "customer.created", data: { object: {} } }); const call = (sig: string) => POST(new Request("http://x/", { method: "POST", body, headers: { "stripe-signature": sig } }));
    expect((await call("t=1,v1=bad")).status).toBe(400); const sig = await sdk.webhooks.generateTestHeaderStringAsync({ payload: body, secret: "whsec_test" }); expect((await call(sig)).status).toBe(200); process.env.STRIPE_WEBHOOK_SECRET = "whsec_other, whsec_test"; expect((await call(sig)).status).toBe(200); expect(await q(`SELECT 1 FROM stripe_events WHERE id=$1`, [id])).toHaveLength(1); delete process.env.STRIPE_WEBHOOK_SECRET;
  });
});
