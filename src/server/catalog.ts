import { one, q } from "./db";
export type ListingCard = { id: string; title: string; price_cents: number; currency: string; stock: number; delivery: "manual" | "instant"; delivery_minutes: number; category: string; game: string | null; hue: number; glyph: string; seller: string; badges: string[]; image: string | null; rating: number | null; reviews: number; completed: number; status: string; is_demo: boolean };
export type Category = { id: string; parent_id: string | null; slug: string; name: string; kind: string; description: string; hue: number; glyph: string; rules: string; active: boolean; listing_allowed: boolean; sort_order: number; seo_title: string | null; seo_description: string | null; count?: number };
const CARD = `SELECT l.id, l.title, l.price_cents, l.currency, l.stock, l.delivery, l.delivery_minutes, l.status, l.is_demo, c.name category, g.name game, c.hue, c.glyph, u.username seller, sp.badges,
  (SELECT file_id FROM listing_images i WHERE i.listing_id=l.id ORDER BY position LIMIT 1) image, r.rating::float8 rating, r.reviews::int reviews,
  (SELECT count(*)::int FROM orders o WHERE o.seller_id=l.seller_id AND o.status='completed') completed
  FROM (__SRC__) l JOIN categories c ON c.id=l.category_id LEFT JOIN categories g ON g.id=c.parent_id JOIN users u ON u.id=l.seller_id JOIN seller_profiles sp ON sp.user_id=l.seller_id
  LEFT JOIN LATERAL (SELECT avg(rating) rating, count(*) reviews FROM reviews WHERE seller_id=l.seller_id AND NOT hidden) r ON true`;
/** Page first, decorate after: per-seller aggregates only run for the rows on screen. */
const LIVE = `FROM listings l JOIN seller_profiles sp0 ON sp0.user_id=l.seller_id AND sp0.status='approved' JOIN users u0 ON u0.id=l.seller_id AND u0.status='active' JOIN categories c0 ON c0.id=l.category_id AND c0.active LEFT JOIN categories g0 ON g0.id=c0.parent_id WHERE l.status='active' AND (g0.id IS NULL OR g0.active)`;
export type Filters = { q?: string; category?: string; min?: number; max?: number; rating?: number; instant?: boolean; stock?: boolean; sort?: string; page?: number; seller?: string; size?: number };
const SORT: Record<string, string> = { newest: "l.created_at DESC, l.id", cheapest: "l.price_cents, l.id", priciest: "l.price_cents DESC, l.id", popular: "l.featured DESC, l.sold_count DESC, l.views DESC, l.id" };
export function tsquery(s: string) { return s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).slice(0, 8).map((w) => `${w}:*`).join(" & "); }
export async function search(f: Filters): Promise<{ items: ListingCard[]; total: number; pages: number; page: number }> {
  const p: unknown[] = []; const w: string[] = []; const add = (sql: string, v: unknown) => { p.push(v); w.push(sql.replaceAll("?", `$${p.length}`)); };
  const ts = f.q ? tsquery(f.q) : "";
  if (ts) add(`(to_tsvector('simple', l.title || ' ' || l.description) @@ to_tsquery('simple', ?) OR to_tsvector('simple', c0.name || ' ' || COALESCE(g0.name,'')) @@ to_tsquery('simple', ?))`, ts);
  if (f.category) add(`(c0.slug=? OR g0.slug=?)`, f.category);
  if (f.seller) add(`l.seller_id=?`, f.seller);
  if (f.min) add(`l.price_cents >= ?`, f.min);
  if (f.max) add(`l.price_cents <= ?`, f.max);
  if (f.rating) add(`(SELECT avg(rating) FROM reviews WHERE seller_id=l.seller_id AND NOT hidden) >= ?`, f.rating);
  if (f.instant) w.push(`l.delivery='instant'`);
  if (f.stock) w.push(`l.stock > 0`);
  const where = w.length ? " AND " + w.join(" AND ") : "";
  const size = f.size ?? 24, order = SORT[f.sort ?? ""] ?? SORT.popular;
  const total = (await one<{ n: number }>(`SELECT count(*) n ${LIVE}${where}`, p))!.n;
  const pages = Math.max(1, Math.ceil(total / size)), page = Math.min(Math.max(1, f.page || 1), pages);
  const items = total ? await q<ListingCard>(`${CARD.replace("__SRC__", `SELECT l.* ${LIVE}${where} ORDER BY ${order} LIMIT ${size} OFFSET ${(page - 1) * size}`)} ORDER BY ${order}`, p) : [];
  return { items, total, pages, page };
}
export async function sellerListings(sellerId: string) {
  return q<ListingCard & { views: number; sold_count: number; flagged_reason: string | null }>(`${CARD.replace("SELECT l.id", "SELECT l.views, l.sold_count, l.flagged_reason, l.id").replace("__SRC__", `SELECT * FROM listings WHERE seller_id=$1 AND status <> 'removed'`)} ORDER BY l.created_at DESC`, [sellerId]);
}
export const games = () => q<Category>(`SELECT g.*, (SELECT count(*)::int FROM listings l JOIN categories c ON c.id=l.category_id WHERE c.parent_id=g.id AND c.active AND l.status='active') count FROM categories g WHERE g.kind='game' AND g.active ORDER BY g.sort_order, g.name`);
export async function categoryBySlug(slug: string) {
  const c = await one<Category>(`SELECT * FROM categories WHERE slug=$1 AND active`, [slug]);
  if (!c) return null;
  const parent = c.parent_id ? await one<Category>(`SELECT * FROM categories WHERE id=$1 AND active`, [c.parent_id]) : null;
  if (c.parent_id && !parent) return null;
  const children = await q<Category>(`SELECT c.*, (SELECT count(*)::int FROM listings l WHERE l.category_id=c.id AND l.status='active') count FROM categories c WHERE parent_id=$1 AND active ORDER BY sort_order`, [parent?.id ?? c.id]);
  return { c, parent, children };
}
export type Detail = ListingCard & { description: string; instructions: string; seller_id: string; category_id: string; category_slug: string; game_slug: string | null; attributes: Record<string, string>; sold_count: number; views: number; created_at: Date; seller_since: Date; avatar: string | null; images: string[]; live: boolean };
export async function listingDetail(id: string): Promise<Detail | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  return one<Detail>(`${CARD.replace("SELECT l.id", `SELECT l.description, l.instructions, l.seller_id, l.category_id, l.attributes, l.sold_count, l.views, l.created_at, c.slug category_slug, g.slug game_slug, u.created_at seller_since, u.avatar_file avatar, (l.status='active' AND sp.status='approved' AND u.status='active' AND c.active AND COALESCE(g.active,true)) live, ARRAY(SELECT file_id::text FROM listing_images i WHERE i.listing_id=l.id ORDER BY position) images, l.id`).replace("__SRC__", "SELECT * FROM listings WHERE id=$1")}`, [id]);
}
export async function sellerStats(id: string) {
  return (await one<{ rating: number | null; reviews: number; completed: number; avg_delivery: number | null; response_rate: number | null; dist: number[] }>(
    `SELECT (SELECT avg(rating)::float8 FROM reviews WHERE seller_id=$1 AND NOT hidden) rating, (SELECT count(*)::int FROM reviews WHERE seller_id=$1 AND NOT hidden) reviews,
     (SELECT count(*)::int FROM orders WHERE seller_id=$1 AND status='completed') completed,
     (SELECT avg(extract(epoch FROM delivered_at - paid_at)/60)::float8 FROM orders WHERE seller_id=$1 AND delivered_at IS NOT NULL) avg_delivery,
     (SELECT (100.0 * count(*) FILTER (WHERE EXISTS (SELECT 1 FROM messages m WHERE m.conversation_id=c.id AND m.sender_id=$1 AND m.kind='user')) / NULLIF(count(*),0))::float8 FROM conversations c WHERE c.seller_id=$1 AND EXISTS (SELECT 1 FROM messages m WHERE m.conversation_id=c.id AND m.sender_id=c.buyer_id AND m.kind='user')) response_rate,
     ARRAY(SELECT (SELECT count(*)::int FROM reviews WHERE seller_id=$1 AND NOT hidden AND rating=s) FROM generate_series(5,1,-1) s) dist`, [id]))!;
}
export async function suggest(term: string) {
  const ts = tsquery(term); if (!ts) return [];
  const [cats, items] = await Promise.all([
    q<{ slug: string; name: string; game: string | null }>(`SELECT c.slug, c.name, g.name game FROM categories c LEFT JOIN categories g ON g.id=c.parent_id WHERE c.active AND c.kind <> 'group' AND to_tsvector('simple', c.name || ' ' || COALESCE(g.name,'')) @@ to_tsquery('simple',$1) ORDER BY c.parent_id NULLS FIRST, c.sort_order LIMIT 4`, [ts]),
    q<{ id: string; title: string }>(`SELECT l.id, l.title ${LIVE} AND to_tsvector('simple', l.title || ' ' || l.description) @@ to_tsquery('simple',$1) ORDER BY l.sold_count DESC LIMIT 5`, [ts]),
  ]);
  return [...cats.map((c) => ({ href: `/c/${c.slug}`, label: c.game ? `${c.game} ${c.name}` : c.name, kind: "Category" })), ...items.map((i) => ({ href: `/listing/${i.id}`, label: i.title, kind: "Product" }))];
}
