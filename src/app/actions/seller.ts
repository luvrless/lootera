"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "@/lib/go";
import type { Result } from "@/components/form";
import type { BotRule } from "@/server/chat";
import { one, q, UserError } from "@/server/db";
import { limit } from "@/server/guard";
import { connectLink, deliverOrder, sellerCancel } from "@/server/orders";
import { confirmPayment, rejectPayment, savePayMethods } from "@/server/direct";
import { confirmPassword } from "@/server/accounts";
import { addStock, answerApplication, apply, clearStock, duplicateListing, listingStatus, saveListing } from "@/server/sellers";
import { actor } from "@/server/session";
import { cents, raw, run, str, uuid } from "./run";
const seller = async () => { const u = await actor(); if (u.seller_status !== "approved") throw new UserError("You need an approved seller account."); return u; };
const refresh = () => revalidatePath("/", "layout");
export const applyToSell = async (_: Result, f: FormData) => run(async () => { const u = await actor(); await apply(u, { name: str(f, "name"), birth: str(f, "birth"), country: str(f, "country"), guardian: str(f, "guardian"), experience: str(f, "experience"), products: str(f, "products"), intro: str(f, "intro"), extra: str(f, "extra"), agree: f.get("agree") === "on" }); refresh(); });
export const answerReview = async (_: Result, f: FormData) => run(async () => { const u = await actor(); await answerApplication(u.id, str(f, "reply")); refresh(); });
export const saveProduct = async (_: Result, f: FormData) => run(async () => {
  const u = await seller(), id = str(f, "id") ? uuid(f, "id") : null, publish = str(f, "intent") !== "draft"; const attributes: Record<string, string> = {};
  const keys = f.getAll("attr_key").map(String), vals = f.getAll("attr_val").map(String); keys.forEach((k, i) => { if (k.trim() && vals[i]?.trim() && Object.keys(attributes).length < 12) attributes[k.trim().slice(0, 40)] = vals[i].trim().slice(0, 120); });
  const delivery = str(f, "delivery") === "instant" ? "instant" : "manual";
  const saved = await saveListing(u.id, id, { category: uuid(f, "category"), title: str(f, "title"), description: str(f, "description"), price: cents(str(f, "price")), stock: Number(str(f, "stock") || 0), delivery, minutes: Number(str(f, "minutes") || 60), instructions: str(f, "instructions"), attributes, images: f.getAll("image").map(String).filter(Boolean), publish });
  refresh(); if (!id) redirect(delivery === "instant" ? `/sell/listings/${saved}?stock=1` : "/sell/listings"); return publish ? "Saved and live." : "Saved. It is not public.";
});
export const changeListing = async (_: Result, f: FormData) => run(async () => { const u = await seller(), id = uuid(f, "id"), to = str(f, "to"); if (to === "copy") { const n = await duplicateListing(u.id, id); refresh(); redirect(`/sell/listings/${n}`); } await listingStatus(u.id, id, to as "active"); refresh(); });
export const stockAdd = async (_: Result, f: FormData) => run(async () => { const u = await seller(); const n = await addStock(u.id, uuid(f, "id"), raw(f, "lines")); refresh(); return `Added ${n} ${n === 1 ? "unit" : "units"}.`; });
export const stockClear = async (_: Result, f: FormData) => run(async () => { const u = await seller(); const n = await clearStock(u.id, uuid(f, "id")); refresh(); return `Removed ${n} unsold units.`; });
export const deliver = async (_: Result, f: FormData) => run(async () => { const u = await actor(); await deliverOrder(u.id, uuid(f, "order"), raw(f, "content")); refresh(); return "Delivered. The buyer has been told."; });
export const cancelSale = async (_: Result, f: FormData) => run(async () => { const u = await actor(); await sellerCancel(u.id, uuid(f, "order"), str(f, "reason")); refresh(); return "Order cancelled. The buyer was told."; });
export const paymentArrived = async (_: Result, f: FormData) => run(async () => { const u = await actor(); await confirmPayment(u.id, uuid(f, "order")); refresh(); return "Payment confirmed."; });
export const paymentMissing = async (_: Result, f: FormData) => run(async () => { const u = await actor(); await rejectPayment(u.id, uuid(f, "order"), str(f, "reason")); refresh(); return "The buyer was told."; });
export const payMethodsSave = async (_: Result, f: FormData) => run(async () => { const u = await seller(); await confirmPassword(u.id, raw(f, "password")); const n = await savePayMethods(u, { paypal: str(f, "paypal"), revolut: str(f, "revolut"), wise: str(f, "wise") }); refresh(); return n ? "Payment details saved. Buyers can pay you now." : "Payment details removed. Buyers cannot order from you until you add one."; });
export const connect = async (): Promise<Result> => run(async () => { const u = await seller(); redirect(await connectLink(u)); });
export const replyReview = async (_: Result, f: FormData) => run(async () => { const u = await seller(), body = str(f, "reply"); if (body.length < 2) throw new UserError("Write a reply first."); const r = await one(`UPDATE reviews SET reply=$3, replied_at=now() WHERE id=$1 AND seller_id=$2 AND reply IS NULL RETURNING id`, [uuid(f, "id"), u.id, body.slice(0, 1000)]); if (!r) throw new UserError("You already replied to this review."); refresh(); return "Reply posted."; });
export const saveStore = async (_: Result, f: FormData) => run(async () => { const u = await seller(); await q(`UPDATE seller_profiles SET tagline=$2 WHERE user_id=$1`, [u.id, str(f, "tagline").slice(0, 120)]); refresh(); return "Store saved."; });
export const saveBot = async (_: Result, f: FormData) => run(async () => {
  const u = await seller(); await limit(`bot:${u.id}`, 60, 3600); let input: BotRule[]; try { input = JSON.parse(raw(f, "rules")); } catch { throw new UserError("The rules could not be read."); }
  if (!Array.isArray(input) || input.length > 20) throw new UserError("A bot can have up to 20 rules.");
  const rules: BotRule[] = input.map((r) => {
    if (!["order_paid", "order_delivered", "message"].includes(r.trigger)) throw new UserError("Choose when each rule runs.");
    const reply = String(r.reply ?? "").trim(); if (!reply || reply.length > 1000) throw new UserError("Every rule needs a reply of up to 1,000 characters.");
    const keywords = (Array.isArray(r.keywords) ? r.keywords : []).map((k) => String(k).trim().slice(0, 40)).filter(Boolean).slice(0, 15); if (r.trigger === "message" && !keywords.length) throw new UserError("Keyword rules need at least one keyword.");
    return { id: /^[\w-]{4,40}$/.test(String(r.id)) ? r.id : crypto.randomUUID(), trigger: r.trigger, keywords, reply, once: !!r.once };
  });
  await q(`INSERT INTO seller_bots (seller_id,enabled,rules) VALUES ($1,$2,$3) ON CONFLICT (seller_id) DO UPDATE SET enabled=$2, rules=$3, updated_at=now()`, [u.id, f.get("enabled") === "on", JSON.stringify(rules)]); return "Bot saved.";
});
