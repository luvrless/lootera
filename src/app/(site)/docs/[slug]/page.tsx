import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "@/components/link";
import { DirectNote } from "@/components/direct";
import { day } from "@/lib/format";
import { meta } from "@/lib/meta";
import { docBySlug, listDocs } from "@/server/docs";
type P = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> { const d = await docBySlug((await params).slug); return d ? meta(`docs/${d.slug}`, `/docs/${d.slug}`, d.title, d.lead) : {}; }
export default async function Page({ params }: P) {
  const { slug } = await params, [d, all] = await Promise.all([docBySlug(slug), listDocs()]); if (!d) notFound();
  return <div className="wrap grid gap-10 py-10 lg:grid-cols-[240px_minmax(0,1fr)]"><nav aria-label="Guides" className="order-last flex flex-col gap-1 border-t border-line pt-6 lg:order-none lg:border-0 lg:pt-0"><Link href="/docs" className="mb-2 font-semibold hover:text-accent">All guides</Link>{all.map((x) => <Link key={x.slug} href={`/docs/${x.slug}`} aria-current={x.slug === d.slug ? "page" : undefined} className={`rounded-ctl px-3 py-2 text-sm ${x.slug === d.slug ? "bg-accent-dim font-medium text-accent" : "text-soft hover:bg-raised hover:text-ink"}`}>{x.title}</Link>)}</nav>
    <article className="prose-lt max-w-[68ch]"><h1 className="text-4xl text-ink sm:text-5xl">{d.title}</h1>{/stripe|\bh[eo]ld|refund|\bfee|payout/i.test(d.body) && <DirectNote className="my-6" />}{d.body.split(/\n{2,}/).map((p, i) => <p key={i} className="whitespace-pre-line text-[17px] leading-relaxed">{p}</p>)}<p className="text-sm text-faint">Updated {day(d.updated_at)}</p><div className="card mt-10 flex flex-wrap items-center justify-between gap-4 p-5"><span className="text-ink">Still stuck?</span><Link href="/support" className="btn btn-primary">Contact support</Link></div></article></div>;
}
