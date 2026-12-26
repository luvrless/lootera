import { categoryBySlug, listingDetail } from "@/server/catalog";
import { one } from "@/server/db";
import { docBySlug } from "@/server/docs";
import { draw, drawPage } from "@/server/og";
import { money } from "@/lib/format";
const recent = new Map<string, Promise<Buffer>>();
/** Keeps the last 60 drawings, so a burst of link previews draws each image once. */
function keep(key: string, make: () => Promise<Buffer>) {
  let p = recent.get(key);
  if (!p) { p = make(); p.catch(() => recent.delete(key)); recent.set(key, p); if (recent.size > 60) recent.delete(recent.keys().next().value!); }
  return p;
}
async function image(kind: string, id?: string): Promise<Buffer | null> {
  if (!id) return drawPage(kind);
  if (kind === "c") {
    const r = await categoryBySlug(id); if (!r) return null; const n = r.parent ? `${r.parent.name} ${r.c.name}` : r.c.name, line = r.c.seo_description || r.c.description || `Buy ${n} from reviewed sellers`;
    return keep(`c:${r.c.slug}:${n}:${line}:${r.c.glyph}`, () => draw({ label: `lootera.shop/c/${r.c.slug}`, title: n, card: r.parent?.name ?? "game shelf", line, tone: "pp", brand: r.c.glyph, icon: r.c.glyph }));
  }
  if (kind === "listing") {
    const l = /^[0-9a-f-]{36}$/i.test(id) ? await listingDetail(id) : null; if (!l?.live) return null;
    return keep(`l:${l.id}:${l.title}:${l.price_cents}:${l.image}`, async () => { const f = l.image ? await one<{ bytes: Buffer }>(`SELECT bytes FROM files WHERE id=$1 AND scope='public'`, [l.image]) : null; return draw({ label: "lootera.shop", title: l.title, card: money(l.price_cents, l.currency), line: `${l.game ? `${l.game}, ` : ""}${l.category}. Sold by ${l.seller}`, tone: "pc", brand: l.glyph, icon: l.glyph, photo: f?.bytes }); });
  }
  if (kind === "seller") {
    const s = await one<{ username: string; tagline: string; bytes: Buffer | null; f: string | null }>(`SELECT u.username, sp.tagline, f.bytes, f.id f FROM users u JOIN seller_profiles sp ON sp.user_id=u.id LEFT JOIN files f ON f.id=u.avatar_file AND f.scope='public' WHERE u.username=$1 AND u.status='active' AND sp.status='approved'`, [id]);
    return s && keep(`s:${s.username}:${s.tagline}:${s.f}`, () => draw({ label: `lootera.shop/seller/${s.username}`, title: s.username, card: "reviewed seller", line: s.tagline || "Browse everything in this store", tone: "pp", icon: "store", photo: s.bytes ?? undefined }));
  }
  if (kind === "docs") { const d = await docBySlug(id); return d && keep(`d:${d.slug}:${d.title}:${d.lead}`, () => draw({ label: `docs.lootera.shop/${d.slug}`, title: d.title, card: d.audience === "seller" ? "for sellers" : "guide", line: d.lead, tone: "pc", icon: "book" })); }
  return null;
}
export async function GET(_: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const key = (await params).key, last = key.length - 1;
  if (key.length > 2 || !key[last].endsWith(".png")) return new Response("Not found", { status: 404 });
  const names = key.map((k, i) => decodeURIComponent(i === last ? k.slice(0, -4) : k));
  try {
    const b = await image(names[0], names[1]); if (!b) return new Response("Not found", { status: 404 });
    return new Response(new Uint8Array(b), { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=3600, s-maxage=86400", "X-Content-Type-Options": "nosniff" } });
  } catch (e) { console.error("[og]", e); return new Response("Error", { status: 500 }); }
}
