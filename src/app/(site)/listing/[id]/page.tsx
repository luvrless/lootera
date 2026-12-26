import { meta } from "@/lib/meta";
import type { Metadata } from "next";
import Link from "@/components/link";
import { notFound } from "next/navigation";
import { ShieldCheck, Zap, Clock } from "lucide-react";
import { addToCart } from "@/app/actions/market";
import { Form } from "@/components/form";
import { Gallery } from "@/components/gallery";
import { Tile } from "@/components/glyph";
import { Report } from "@/components/report";
import { ReviewList } from "@/components/reviews";
import { Avatar, Crumbs, Grid, Pill, SellerName, Stars } from "@/components/ui";
import { listingDetail, search, sellerStats } from "@/server/catalog";
import { q } from "@/server/db";
import { currentUser } from "@/server/session";
import { payMode } from "@/server/paymode";
import { settings } from "@/server/settings";
import { computeOrderAmounts } from "@/lib/money";
import { day, minutesLabel, money, num } from "@/lib/format";
import { hasPermission } from "@/lib/permissions";
type P = { params: Promise<{ id: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> { const l = await listingDetail((await params).id); return l?.live ? meta(`listing/${l.id}`, `/listing/${l.id}`, l.title, l.description.slice(0, 155)) : { robots: { index: false } }; }
export default async function Page({ params }: P) {
  const l = await listingDetail((await params).id); const u = await currentUser();
  if (!l || (!l.live && l.seller_id !== u?.id && !hasPermission(u, "listings.moderate"))) notFound();
  if (l.live && l.seller_id !== u?.id) await q(`UPDATE listings SET views=views+1 WHERE id=$1`, [l.id]);
  const [s, st, more] = await Promise.all([settings(), sellerStats(l.seller_id), search({ category: l.category_slug, size: 5 })]);
  const direct = (await payMode()) === "direct", payable = !direct || (await q(`SELECT 1 FROM seller_profiles WHERE user_id=$1 AND pay_methods_enc IS NOT NULL`, [l.seller_id])).length > 0, a = computeOrderAmounts(l.price_cents, 1, direct ? 0 : s.service_surcharge_bps); const related = more.items.filter((x) => x.id !== l.id).slice(0, 4);
  return <div className="wrap py-6">
    <Crumbs items={[["Browse", "/browse"], ...(l.game ? [[l.game, `/c/${l.game_slug}`] as [string, string]] : []), [l.category, `/c/${l.category_slug}`]]} />
    {!l.live && <p className="mb-4 rounded-ctl bg-warn-dim px-4 py-3 text-sm text-warn">This listing is not public. Only you and staff can see it.</p>}
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:grid-rows-[auto_1fr] lg:gap-8"><div>
      {l.images.length ? <Gallery images={l.images} title={l.title} /> : <Tile hue={l.hue} glyph={l.glyph} className="aspect-[16/8] rounded-card" size="w-[20%]" />}</div><div className="space-y-8 max-lg:order-last">
      <section><h2 className="text-xl font-semibold">Description</h2><p className="mt-3 max-w-[70ch] whitespace-pre-wrap break-words text-soft">{l.description}</p>{Object.keys(l.attributes).length > 0 && <dl className="mt-5 grid max-w-xl grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">{Object.entries(l.attributes).map(([k, v]) => <div key={k} className="contents"><dt className="text-faint">{k}</dt><dd>{v}</dd></div>)}</dl>}{l.instructions && <><h3 className="mt-6 font-semibold">Before you buy</h3><p className="mt-2 max-w-[70ch] whitespace-pre-wrap text-soft">{l.instructions}</p></>}</section>
      <section><h2 className="mb-3 text-xl font-semibold">Seller reviews</h2><ReviewList sellerId={l.seller_id} stats={st} /></section></div>
      <aside className="space-y-4 lg:sticky lg:top-24 lg:col-start-2 lg:row-span-2 lg:row-start-1"><div className="card p-5">{l.is_demo && <Pill tone="warn">Demo listing</Pill>}<h1 className="mt-1 text-xl leading-snug font-semibold">{l.title}</h1><p className="num mt-1 text-sm text-faint">{l.sold_count ? `${num(l.sold_count)} sold, ` : ""}{l.stock ? `${num(l.stock)} in stock` : "Sold out"}</p>
        <p className="num mt-4 text-3xl font-bold tracking-tight">{money(l.price_cents, l.currency)}</p><dl className="num mt-3 space-y-1.5 border-t border-line pt-3 text-sm"><div className="flex justify-between text-soft"><dt>Service fee{direct ? "" : ` (${s.service_surcharge_bps / 100}%)`}</dt><dd>{money(a.surchargeCents, l.currency)}</dd></div><div className="flex justify-between font-medium"><dt>Total for one</dt><dd>{money(a.totalCents, l.currency)}</dd></div></dl>
        <p className={`mt-4 flex items-center gap-2 text-sm ${l.delivery === "instant" ? "text-good" : "text-soft"}`}>{l.delivery === "instant" ? <><Zap className="size-4" />{direct ? "Delivered once the seller confirms your payment" : "Delivered as soon as payment clears"}</> : <><Clock className="size-4" />Seller delivers within {minutesLabel(l.delivery_minutes)}</>}</p>
        <div className="mt-5">{l.seller_id === u?.id ? <Link href={`/sell/listings/${l.id}`} className="btn btn-plain btn-lg w-full">Edit your listing</Link> : l.stock > 0 && l.live ? <div className="space-y-2.5"><Form action={addToCart} submit="Buy now" size="full" second={{ label: "Add to cart", name: "go", value: "cart" }}><input type="hidden" name="listing" value={l.id} /><label className="flex items-center justify-between text-sm"><span className="font-medium">Quantity</span><input name="quantity" type="number" min={1} max={Math.min(l.stock, 999)} defaultValue={1} className="field num w-24" /></label></Form></div> : <button disabled className="btn btn-plain btn-lg w-full">Sold out</button>}</div>
        <p className="mt-4 flex gap-2.5 border-t border-line pt-4 text-[13px] text-soft"><ShieldCheck className="size-5 shrink-0 text-accent" aria-hidden /><span>{direct && !payable ? <b className="text-warn">This seller has not added payment details yet, so you cannot order right now. </b> : null}{direct ? "You pay this seller directly. Lootera does not hold the money or refund it." : "Your payment is held until you confirm delivery."} <Link className="link" href="/legal/buyer-protection">How protection works</Link></span></p></div>
        <Link href={`/seller/${l.seller}`} className="card block p-5 transition-colors hover:border-line-strong hover:bg-raised"><div className="flex items-center gap-3"><Avatar name={l.seller} file={l.avatar} className="size-12" /><div className="min-w-0"><p className="font-semibold"><SellerName name={l.seller} badges={l.badges} /></p><Stars value={st.rating} count={st.reviews} /></div></div><dl className="num mt-4 grid grid-cols-3 gap-2 text-sm"><div><dt className="text-[13px] text-faint">Completed</dt><dd>{num(st.completed)}</dd></div><div><dt className="text-[13px] text-faint">Delivers in</dt><dd>{st.avg_delivery === null ? "New" : minutesLabel(Math.max(1, Math.round(st.avg_delivery)))}</dd></div><div><dt className="text-[13px] text-faint">Joined</dt><dd>{day(l.seller_since).split(" ").slice(1).join(" ")}</dd></div></dl></Link>
        {u && u.id !== l.seller_id && <Report type="listing" target={l.id} label="Report listing" />}</aside></div>
    {related.length > 0 && <section className="mt-14"><h2 className="mb-4 text-xl font-semibold">More in {l.category}</h2><Grid items={related} /></section>}</div>;
}
