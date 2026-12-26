import type { Metadata } from "next";
import Link from "@/components/link";
import { notFound } from "next/navigation";
import { meta } from "@/lib/meta";
import { DirectNote } from "@/components/direct";
import { LEGAL, TERMS_VERSION } from "@/lib/legal";
type P = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> { const { slug } = await params, d = Object.hasOwn(LEGAL, slug) ? LEGAL[slug] : null; return d ? meta(slug, `/legal/${slug}`, d.title) : {}; }
export default async function Page({ params }: P) { const { slug } = await params; const d = Object.hasOwn(LEGAL, slug) ? LEGAL[slug] : null; if (!d) notFound(); return <div className="wrap grid gap-10 py-10 lg:grid-cols-[220px_minmax(0,1fr)]"><nav aria-label="Policies" className="flex flex-wrap gap-x-4 gap-y-1 text-sm lg:flex-col lg:gap-2">{Object.entries(LEGAL).map(([k, v]) => <Link key={k} href={`/legal/${k}`} aria-current={k === slug ? "page" : undefined} className={k === slug ? "font-medium text-ink" : "text-soft hover:text-ink"}>{v.title}</Link>)}</nav><article className="prose-lt max-w-[68ch]"><h1 className="text-4xl font-bold text-ink">{d.title}</h1>{slug !== "about" && <p className="text-sm text-faint">Version {TERMS_VERSION}. This is a draft pending legal review.</p>}{["terms", "buyer-protection", "seller-agreement", "seller-rules", "refunds", "disputes", "about"].includes(slug) && <DirectNote className="my-6" />}{d.body.map(([h, t]) => <section key={h}><h2>{h}</h2><p>{t}</p></section>)}</article></div>; }
