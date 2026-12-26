import { meta } from "@/lib/meta";
import type { Metadata } from "next";
import Link from "@/components/link";
import { notFound } from "next/navigation";
import { Glyph, tileStyle } from "@/components/glyph";
import { Results } from "@/components/results";
import { Crumbs } from "@/components/ui";
import { categoryBySlug } from "@/server/catalog";
type P = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string>> };
export async function generateMetadata({ params }: P): Promise<Metadata> { const r = await categoryBySlug((await params).slug); if (!r) return {}; const n = r.parent ? `${r.parent.name} ${r.c.name}` : r.c.name; return meta(`c/${r.c.slug}`, `/c/${r.c.slug}`, r.c.seo_title ?? n, r.c.seo_description ?? (r.c.description || `Buy ${n} from reviewed sellers on Lootera.`)); }
export default async function Page({ params, searchParams }: P) {
  const { slug } = await params; const r = await categoryBySlug(slug); if (!r) notFound(); const top = r.parent ?? r.c;
  return <><div className="tile relative overflow-hidden" style={tileStyle(top.hue, top.glyph)}><Glyph name={top.glyph} className="absolute top-1/2 right-[7%] h-auto w-36 -translate-y-1/2 max-sm:right-4 max-sm:w-16" /><div className="wrap relative py-8 text-ink sm:py-12"><div className="[&_*]:text-ink/80"><Crumbs items={r.parent ? [["Browse", "/browse"], [r.parent.name, `/c/${r.parent.slug}`], [r.c.name, ""]] : [["Browse", "/browse"], [r.c.name, ""]]} /></div><h1 className="text-3xl font-bold sm:text-5xl">{r.parent ? `${r.parent.name} ${r.c.name}` : r.c.name}</h1>{(r.c.description || top.description) && <p className="mt-2 max-w-[46ch] text-ink/85">{r.c.description || top.description}</p>}</div></div>
    <div className="wrap py-6"><nav aria-label="Product types" className="mb-6 flex flex-wrap gap-2"><Link href={`/c/${top.slug}`} aria-current={!r.parent ? "page" : undefined} className={`btn btn-sm ${!r.parent ? "btn-primary" : "btn-plain"}`}>All</Link>{r.children.map((c) => <Link key={c.slug} href={`/c/${c.slug}`} aria-current={c.slug === slug ? "page" : undefined} className={`btn btn-sm ${c.slug === slug ? "btn-primary" : "btn-plain"}`}>{c.name}{!!c.count && <span className="num opacity-70">{c.count}</span>}</Link>)}</nav><Results base={`/c/${slug}`} v={await searchParams} category={slug} /></div></>;
}
