"use server";
import { redirect } from "@/lib/go";
import { revalidatePath } from "next/cache";
import type { Result } from "@/components/form";
import { one, q, UserError } from "@/server/db";
import { limit } from "@/server/guard";
import { confirmOrder, openDispute, startCheckout, startDonation } from "@/server/orders";
import { cancelDirect, markPaid, placeDirectOrders } from "@/server/direct";
import { payMode } from "@/server/paymode";
import { notify } from "@/server/notify";
import { actor, currentUser } from "@/server/session";
import { cents, raw, run, str, uuid } from "./run";
export const addToCart = async (_: Result, f: FormData) => run(async () => {
  const id = uuid(f, "listing"); const cur = await currentUser(); if (!cur) redirect(`/login?next=${encodeURIComponent(`/listing/${id}`)}`); const u = await actor();
  const n = Number(str(f, "quantity") || 1); if (!Number.isInteger(n) || n < 1 || n > 999) throw new UserError("Choose a quantity between 1 and 999.");
  const l = await one<{ stock: number; seller_id: string }>(`SELECT stock, seller_id FROM listings WHERE id=$1 AND status='active'`, [id]);
  if (!l) throw new UserError("This listing is no longer available."); if (l.seller_id === u.id) throw new UserError("This is your own listing.");
  const has = (await one<{ quantity: number }>(`SELECT quantity FROM cart_items WHERE user_id=$1 AND listing_id=$2`, [u.id, id]))?.quantity ?? 0;
  if (has + n > l.stock) throw new UserError(l.stock ? `Only ${l.stock} available${has ? `, and ${has} already in your cart` : ""}.` : "This is sold out.");
  if ((await one<{ n: number }>(`SELECT count(*) n FROM cart_items WHERE user_id=$1`, [u.id]))!.n >= 30) throw new UserError("Your cart is full. Check out first.");
  await q(`INSERT INTO cart_items (user_id,listing_id,quantity) VALUES ($1,$2,$3) ON CONFLICT (user_id,listing_id) DO UPDATE SET quantity=cart_items.quantity+$3`, [u.id, id, n]);
  if (str(f, "go") !== "cart") redirect("/cart"); revalidatePath("/", "layout"); return "Added to your cart.";
});
export const setQuantity = async (_: Result, f: FormData) => run(async () => {
  const u = await actor(), id = uuid(f, "listing"), n = Number(str(f, "quantity"));
  if (n === 0) await q(`DELETE FROM cart_items WHERE user_id=$1 AND listing_id=$2`, [u.id, id]);
  else { if (!Number.isInteger(n) || n < 1 || n > 999) throw new UserError("Choose a quantity between 1 and 999."); await q(`UPDATE cart_items SET quantity=$3 WHERE user_id=$1 AND listing_id=$2`, [u.id, id, n]); }
  revalidatePath("/", "layout");
});
export const checkout = async (_: Result, f: FormData) => run(async () => { const u = await actor(); if (f.get("terms") !== "on") throw new UserError("Accept the buyer terms to continue."); if ((await payMode()) === "direct") { const n = await placeDirectOrders(u, uuid(f, "key")); revalidatePath("/", "layout"); redirect(n.length === 1 ? `/account/orders/${n[0]}` : "/account/orders?status=pending_payment"); } redirect(await startCheckout(u, uuid(f, "key"))); });
export const donate = async (_: Result, f: FormData) => run(async () => { const u = await currentUser(); redirect(await startDonation(u, cents(str(f, "amount")))); });
export const confirmReceipt = async (_: Result, f: FormData) => run(async () => { const u = await actor(); await confirmOrder(uuid(f, "order"), u.id); revalidatePath("/account/orders", "layout"); return "Order completed. Thanks for confirming."; });
export const paidDirect = async (_: Result, f: FormData) => run(async () => { const u = await actor(); await markPaid(u.id, uuid(f, "order"), str(f, "kind"), str(f, "reference")); revalidatePath("/", "layout"); return "The seller was told to check."; });
export const cancelUnpaid = async (_: Result, f: FormData) => run(async () => { const u = await actor(); await cancelDirect(u.id, uuid(f, "order"), "buyer"); revalidatePath("/", "layout"); return "Order cancelled."; });
export const reportProblem = async (_: Result, f: FormData) => run(async () => { const u = await actor(); await openDispute(u.id, uuid(f, "order"), str(f, "category"), raw(f, "reason")); revalidatePath("/account/orders", "layout"); return "Problem reported. Staff can now see this order."; });
export const addEvidence = async (_: Result, f: FormData) => run(async () => {
  const u = await actor(), id = uuid(f, "dispute"), body = str(f, "body"), file = str(f, "file") || null; if (!body && !file) throw new UserError("Write something or attach a file.");
  const d = await one<{ status: string; buyer_id: string; seller_id: string; number: number }>(`SELECT d.status, o.buyer_id, o.seller_id, o.number FROM disputes d JOIN orders o ON o.id=d.order_id WHERE d.id=$1 AND (o.buyer_id=$2 OR o.seller_id=$2)`, [id, u.id]);
  if (!d || d.status.startsWith("resolved")) throw new UserError("This dispute is closed.");
  if (file && !(await one(`SELECT 1 FROM files WHERE id=$1 AND owner_id=$2 AND scope='dispute' AND scope_id=$3`, [file, u.id, id]))) throw new UserError("That attachment is not available.");
  await limit(`evidence:${id}:${u.id}`, 30, 86400);
  await q(`INSERT INTO dispute_entries (dispute_id, author_id, body, file_id) VALUES ($1,$2,$3,$4)`, [id, u.id, body.slice(0, 4000) || "Attachment", file]);
  if (u.id === d.seller_id && d.status === "waiting_seller") await q(`UPDATE disputes SET status='under_review' WHERE id=$1`, [id]);
  const other = u.id === d.buyer_id ? d.seller_id : d.buyer_id; await notify(other, "orders", "New dispute reply", `Order #${d.number}`, `${other === d.buyer_id ? "/account" : "/sell"}/orders/${d.number}`);
  revalidatePath("/", "layout"); return "Added to the dispute.";
});
export const review = async (_: Result, f: FormData) => run(async () => {
  const u = await actor(), id = uuid(f, "order"), rating = Number(str(f, "rating")); if (![1, 2, 3, 4, 5].includes(rating)) throw new UserError("Choose a rating from 1 to 5.");
  const o = await one<{ seller_id: string; number: number }>(`SELECT seller_id, number FROM orders WHERE id=$1 AND buyer_id=$2 AND status='completed'`, [id, u.id]); if (!o) throw new UserError("Only completed orders can be reviewed.");
  const r = await one(`INSERT INTO reviews (order_id,buyer_id,seller_id,rating,body) VALUES ($1,$2,$3,$4,$5) ON CONFLICT (order_id) DO NOTHING RETURNING id`, [id, u.id, o.seller_id, rating, str(f, "body").slice(0, 1500) || null]); if (!r) throw new UserError("You already reviewed this order.");
  await notify(o.seller_id, "reviews", `New ${rating}-star review`, `Order #${o.number}`, "/sell/reviews"); revalidatePath("/", "layout"); return "Thanks, your review is live.";
});
const REPORTS = ["fraud", "misleading", "prohibited", "harassment", "spam", "other"];
export const report = async (_: Result, f: FormData) => run(async () => {
  const u = await actor(), type = str(f, "type"), body = str(f, "body"); if (!["listing", "user", "review", "message"].includes(type) || !REPORTS.includes(str(f, "category"))) throw new UserError("Choose a reason."); if (body.length < 10) throw new UserError("Add a short description so staff can act on it.");
  await limit(`report:${u.id}`, 15, 86400); await q(`INSERT INTO reports (reporter_id,target_type,target_id,category,description) VALUES ($1,$2,$3,$4,$5)`, [u.id, type, str(f, "target").slice(0, 80), str(f, "category"), body.slice(0, 3000)]); return "Thanks. Staff will look into it.";
});
