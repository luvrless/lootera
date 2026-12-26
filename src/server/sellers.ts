import { one, q, tx, UserError } from "./db";
import { seal } from "./crypto";
import { audit, limit } from "./guard";
import { notify } from "./notify";
import { settings } from "./settings";
import { ownPublic } from "./files";
import { TERMS_VERSION } from "../lib/legal";

export function ageOn(birth: string, now = new Date()) {
  const m = birth.match(/^(\d{4})-(\d{2})-(\d{2})$/); if (!m) throw new UserError("Enter your date of birth.");
  const [y, mo, d] = m.slice(1).map(Number); const t = new Date(Date.UTC(y, mo - 1, d));
  if (t.getUTCMonth() !== mo - 1 || t > now || y < 1900) throw new UserError("Enter a real date of birth.");
  let a = now.getUTCFullYear() - y; if (now.getUTCMonth() < mo - 1 || (now.getUTCMonth() === mo - 1 && now.getUTCDate() < d)) a--; return a;
}
export type Application = { name: string; birth: string; country: string; guardian: string; experience: string; products: string; intro: string; extra: string; agree: boolean };
export async function apply(user: { id: string; username: string }, a: Application) {
  await limit(`apply:${user.id}`, 5, 86400);
  const s = await settings();
  if (!a.agree) throw new UserError("Accept the seller agreement and rules to continue.");
  if (a.name.length < 4) throw new UserError("Enter your full legal name.");
  if (!/^[A-Z]{2}$/.test(a.country)) throw new UserError("Choose your country.");
  if (a.products.length < 20 || a.intro.length < 30) throw new UserError("Tell us a little more about yourself and what you want to sell.");
  const age = ageOn(a.birth); if (age < s.min_seller_age) throw new UserError(`You must be at least ${s.min_seller_age} to sell on Lootera.`);
  if (age < 18 && a.guardian.length < 8) throw new UserError("Add the name and email of a parent or guardian who agrees.");
  if (await one(`SELECT 1 FROM seller_profiles WHERE user_id=$1 AND status IN ('approved','suspended')`, [user.id])) throw new UserError("You already have a seller account.");
  const ctx = `application:${user.id}`;
  const r = await tx(async (c) => {
    const r = await one<{ id: string }>(`INSERT INTO seller_applications (user_id,legal_name_enc,birth_date_enc,country,guardian_required,guardian_contact_enc,experience,products,intro,extra) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT DO NOTHING RETURNING id`,
      [user.id, seal(a.name.slice(0, 120), ctx), seal(a.birth, ctx), a.country, age < 18, a.guardian ? seal(a.guardian.slice(0, 200), ctx) : null, a.experience.slice(0, 2000), a.products.slice(0, 2000), a.intro.slice(0, 2000), a.extra.slice(0, 2000)], c);
    if (!r) throw new UserError("You already have an application in review.");
    await q(`INSERT INTO agreement_acceptances (user_id, agreement, version) VALUES ($1,'seller-agreement',$2) ON CONFLICT DO NOTHING`, [user.id, TERMS_VERSION], c);
    return r;
  });
  await notify(user.id, "account", "Application received", "We will email you when it has been reviewed.", "/sell", { template: "application_received", content: { subject: "We received your seller application", heading: "Application received", intro: "A member of our team will review it. You can check the status on your seller page at any time.", button: { label: "View status", href: "/sell" } } });
  return r.id;
}
export async function answerApplication(userId: string, text: string) {
  if (text.length < 5) throw new UserError("Write your answer first.");
  const r = await one(`UPDATE seller_applications SET applicant_reply=$2, status='under_review', updated_at=now() WHERE user_id=$1 AND status='info_required' RETURNING id`, [userId, text.slice(0, 3000)]);
  if (!r) throw new UserError("There is nothing to answer right now.");
}
const OUTCOME = {
  under_review: ["Your application is being reviewed", "Someone on our team has picked up your application."],
  info_required: ["We need a bit more information", "Answer the question below so we can finish reviewing your application."],
  approved: ["You can sell on Lootera", "Your application was approved. Connect your payout account, then publish your first listing."],
  rejected: ["Your application was not approved", "We could not approve your application this time."],
} as const;
export async function reviewApplication(staff: { id: string; role: string }, id: string, status: keyof typeof OUTCOME, message: string, note: string) {
  if (!(status in OUTCOME)) throw new UserError("Choose a decision.");
  if (["info_required", "rejected"].includes(status) && message.length < 10) throw new UserError("Write a message to the applicant explaining what you need or why.");
  const a = await tx(async (c) => {
    const a = await one<{ user_id: string; username: string }>(`UPDATE seller_applications sa SET status=$2, staff_message=$3, internal_note=COALESCE(NULLIF($4,''), internal_note), reviewed_by=$5, reviewed_at=now(), updated_at=now() FROM users u WHERE u.id=sa.user_id AND sa.id=$1 AND sa.status IN ('pending','under_review','info_required') RETURNING sa.user_id, u.username`, [id, status, message.slice(0, 2000) || null, note.slice(0, 2000), staff.id], c);
    if (!a) throw new UserError("This application was already decided.");
    if (a.user_id === staff.id && staff.role !== "founder") throw new UserError("You cannot review your own application.");
    if (status === "approved") await q(`INSERT INTO seller_profiles (user_id,status,display_name,badges,approved_at,reviewed_by,reviewed_at) VALUES ($1,'approved',$2,'{verified}',now(),$3,now()) ON CONFLICT (user_id) DO UPDATE SET status='approved', approved_at=now(), reviewed_by=$3, reviewed_at=now()`, [a.user_id, a.username, staff.id], c);
    await audit(staff, `application.${status}`, ["application", id], {}, c);
    return a;
  });
  const [subject, intro] = OUTCOME[status];
  await notify(a.user_id, "account", subject, message.slice(0, 200) || intro, "/sell", { template: `application_${status}`, content: { subject, heading: subject, intro, quote: message || undefined, button: { label: status === "approved" ? "Set up your store" : "Open your application", href: "/sell" } } });
}

export type ListingInput = { category: string; title: string; description: string; price: number; stock: number; delivery: "manual" | "instant"; minutes: number; instructions: string; attributes: Record<string, string>; images: string[]; publish: boolean };
export async function screen(text: string): Promise<string | null> {
  const flat = ` ${text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ")} `; let flag: string | null = null;
  for (const r of await q<{ phrase: string; action: string }>(`SELECT phrase, action FROM listing_rules`)) if (flat.includes(` ${r.phrase.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `)) { if (r.action === "block") throw new UserError(`"${r.phrase}" is not allowed in listings. See the prohibited products page.`); flag ??= `Contains "${r.phrase}"`; }
  return flag;
}
export async function saveListing(sellerId: string, id: string | null, i: ListingInput) {
  if (i.title.length < 5 || i.title.length > 140) throw new UserError("The title needs 5 to 140 characters.");
  if (i.description.length < 20 || i.description.length > 8000) throw new UserError("The description needs 20 to 8,000 characters.");
  if (!Number.isSafeInteger(i.price) || i.price < 50 || i.price > 1_000_000) throw new UserError("Set a price between 0.50 and 10,000.");
  if (!Number.isInteger(i.stock) || i.stock < 0 || i.stock > 100_000) throw new UserError("Enter a stock number between 0 and 100,000.");
  if (!Number.isInteger(i.minutes) || i.minutes < 0 || i.minutes > 20160) throw new UserError("Choose a delivery time.");
  if (i.images.length > 6) throw new UserError("Add up to 6 images.");
  if (!(await one(`SELECT 1 FROM categories c JOIN categories g ON g.id=c.parent_id WHERE c.id=$1 AND c.active AND g.active AND c.listing_allowed`, [i.category]))) throw new UserError("Choose a category that is open for listings.");
  await ownPublic(sellerId, i.images);
  const flag = await screen(`${i.title} ${i.description} ${i.instructions}`); await limit(`listing:${sellerId}`, 60, 3600);
  const cur = (await settings()).currency; const status = i.publish ? "active" : "draft";
  return tx(async (c) => {
    let row: { id: string } | null;
    if (id) {
      row = await one(`UPDATE listings SET category_id=$3,title=$4,description=$5,price_cents=$6,stock=CASE WHEN delivery='instant' THEN stock ELSE $7 END,delivery_minutes=CASE WHEN delivery='instant' THEN 0 ELSE $8 END,instructions=$9,attributes=$10,flagged_reason=$11,status=CASE WHEN $12 THEN 'active'::listing_status WHEN status='active' THEN 'paused' ELSE status END,updated_at=now() WHERE id=$1 AND seller_id=$2 AND status<>'removed' RETURNING id`, [id, sellerId, i.category, i.title, i.description, i.price, i.stock, i.minutes, i.instructions.slice(0, 2000), i.attributes, flag, i.publish], c);
      if (!row) throw new UserError("Listing not found.");
      await q(`DELETE FROM listing_images WHERE listing_id=$1`, [id], c);
    } else row = await one(`INSERT INTO listings (seller_id,category_id,title,description,price_cents,currency,stock,delivery,delivery_minutes,instructions,attributes,flagged_reason,status) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id`, [sellerId, i.category, i.title, i.description, i.price, cur, i.delivery === "instant" ? 0 : i.stock, i.delivery, i.delivery === "instant" ? 0 : i.minutes, i.instructions.slice(0, 2000), i.attributes, flag, status], c);
    for (const [p, f] of i.images.entries()) await q(`INSERT INTO listing_images (listing_id,file_id,position) VALUES ($1,$2,$3)`, [row!.id, f, p], c);
    return row!.id;
  });
}
export async function listingStatus(sellerId: string, id: string, status: "active" | "paused" | "removed") {
  if (!["active", "paused", "removed"].includes(status)) throw new UserError("Unknown action.");
  if (!(await one(`UPDATE listings SET status=$3, updated_at=now() WHERE id=$1 AND seller_id=$2 AND status<>'removed' RETURNING id`, [id, sellerId, status]))) throw new UserError("Listing not found.");
}
export async function duplicateListing(sellerId: string, id: string) {
  return tx(async (c) => {
    const r = await one<{ id: string }>(`INSERT INTO listings (seller_id,category_id,title,description,price_cents,currency,stock,delivery,delivery_minutes,instructions,attributes,status) SELECT seller_id,category_id,left('Copy of ' || title,140),description,price_cents,currency,0,delivery,delivery_minutes,instructions,attributes,'draft' FROM listings WHERE id=$1 AND seller_id=$2 AND status<>'removed' RETURNING id`, [id, sellerId], c);
    if (!r) throw new UserError("Listing not found."); await q(`INSERT INTO listing_images SELECT $2, file_id, position FROM listing_images WHERE listing_id=$1`, [id, r.id], c); return r.id;
  });
}
/** Instant stock: one line is one unit. Encrypted before it is stored, and never shown again in full. */
export async function addStock(sellerId: string, id: string, text: string) {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean); if (!lines.length) throw new UserError("Add at least one line.");
  if (lines.length > 500 || lines.some((l) => l.length > 2000)) throw new UserError("Add up to 500 lines at a time, each up to 2,000 characters.");
  if (new Set(lines).size !== lines.length) throw new UserError("Some lines are repeated. Every unit must be unique.");
  return tx(async (c) => {
    if (!(await one(`UPDATE listings SET stock=stock+$3, updated_at=now() WHERE id=$1 AND seller_id=$2 AND delivery='instant' AND status<>'removed' RETURNING id`, [id, sellerId, lines.length], c))) throw new UserError("Listing not found.");
    await q(`INSERT INTO stock_items (listing_id, payload_enc) SELECT $1, unnest($2::text[])`, [id, lines.map((l) => seal(l, "stock"))], c); return lines.length;
  });
}
/** Units reserved by an open checkout stay put: only stock the listing still counts can be cleared. */
export async function clearStock(sellerId: string, id: string) {
  return tx(async (c) => {
    const l = await one<{ stock: number }>(`SELECT stock FROM listings WHERE id=$1 AND seller_id=$2 AND delivery='instant' FOR UPDATE`, [id, sellerId], c); if (!l) throw new UserError("Listing not found.");
    const r = await q(`DELETE FROM stock_items WHERE id IN (SELECT id FROM stock_items WHERE listing_id=$1 AND order_id IS NULL ORDER BY created_at DESC LIMIT $2) RETURNING id`, [id, l.stock], c);
    await q(`UPDATE listings SET stock=stock-$2 WHERE id=$1`, [id, r.length], c); return r.length;
  });
}
export type Point = { d: string; v: number };
export async function sellerOverview(id: string, days: number) {
  const [k, sales, orders, top] = await Promise.all([
    one<Record<"earned" | "waiting" | "cleared" | "sent" | "todo" | "disputes" | "views" | "sold", number>>(`SELECT
      COALESCE(sum(seller_earnings_cents-seller_refunded_cents) FILTER (WHERE status='completed' AND completed_at > now()-make_interval(days=>$2)),0)::int earned,
      COALESCE(sum(seller_earnings_cents) FILTER (WHERE pay_via='stripe' AND status IN ('paid','delivered','disputed')),0)::int waiting,
      COALESCE(sum(seller_earnings_cents-seller_refunded_cents) FILTER (WHERE release_state IN ('eligible','transferring','failed','held') AND status='completed'),0)::int cleared,
      COALESCE(sum(seller_earnings_cents-seller_refunded_cents) FILTER (WHERE release_state='transferred'),0)::int sent,
      (count(*) FILTER (WHERE status='paid' OR (status='pending_payment' AND buyer_paid_at IS NOT NULL)))::int todo, (count(*) FILTER (WHERE status='disputed'))::int disputes, (count(*) FILTER (WHERE paid_at > now()-make_interval(days=>$2)))::int sold,
      (SELECT COALESCE(sum(views),0)::int FROM listings WHERE seller_id=$1) views FROM orders WHERE seller_id=$1`, [id, days]),
    q<Point>(`SELECT to_char(g,'YYYY-MM-DD') d, COALESCE(sum(o.seller_earnings_cents-o.seller_refunded_cents),0)::int v FROM generate_series(current_date-$2::int+1, current_date, '1 day') g LEFT JOIN orders o ON o.seller_id=$1 AND o.status='completed' AND o.completed_at::date=g::date GROUP BY g ORDER BY g`, [id, days]),
    q<Point>(`SELECT to_char(g,'YYYY-MM-DD') d, count(o.id)::int v FROM generate_series(current_date-$2::int+1, current_date, '1 day') g LEFT JOIN orders o ON o.seller_id=$1 AND o.paid_at::date=g::date GROUP BY g ORDER BY g`, [id, days]),
    q<{ id: string; title: string; sold_count: number; views: number; stock: number }>(`SELECT id,title,sold_count,views,stock FROM listings WHERE seller_id=$1 AND status='active' ORDER BY sold_count DESC, views DESC LIMIT 5`, [id]),
  ]);
  return { k: k!, sales, orders, top };
}
