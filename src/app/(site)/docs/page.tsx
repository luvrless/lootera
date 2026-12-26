import { ArrowRight, Route } from "lucide-react";
import Link from "@/components/link";
import { LEGAL } from "@/lib/legal";
import { meta } from "@/lib/meta";
import { listDocs, type Doc } from "@/server/docs";
export const metadata = meta("docs", "/docs");
const Group = ({ title, items }: { title: string; items: Doc[] }) => items.length > 0 && <section><h2 className="display text-2xl">{title}</h2><ul className="mt-4 grid gap-3 sm:grid-cols-2">{items.map((d) => <li key={d.slug}><Link href={`/docs/${d.slug}`} className="card block h-full p-5 transition-colors hover:border-accent hover:bg-raised"><span className="font-semibold">{d.title}</span><span className="mt-1 line-clamp-2 block text-sm text-soft">{d.lead}</span></Link></li>)}</ul></section>;
export default async function Page() {
  const docs = await listDocs();
  return <div className="wrap py-12"><div className="flex items-end justify-between gap-6"><div><h1 className="text-5xl sm:text-6xl">Docs</h1><p className="mt-3 max-w-[52ch] text-lg text-soft">Short guides to buying, selling and staying safe on Lootera.</p></div><img src="/brand/cat.svg" alt="" width={260} height={170} className="hidden h-auto w-[220px] md:block" /></div>
    <Link href="/docs/how-it-works" className="mt-10 flex items-center gap-5 rounded-card bg-accent p-6 text-accent-ink transition-colors hover:bg-[#f7a1ba]"><Route className="size-9 shrink-0" aria-hidden /><span className="flex-1"><span className="display block text-2xl">How it works</span><span className="block">Every order step by step, for buyers and sellers.</span></span><ArrowRight className="size-6 shrink-0" aria-hidden /></Link>
    <div className="mt-12 space-y-12"><Group title="Buying and accounts" items={docs.filter((d) => d.audience === "public")} /><Group title="Selling" items={docs.filter((d) => d.audience === "seller")} />
      <section><h2 className="display text-2xl">Policies</h2><ul className="mt-4 flex flex-wrap gap-2">{Object.entries(LEGAL).map(([k, v]) => <li key={k}><Link href={`/legal/${k}`} className="btn btn-ghost btn-sm">{v.title}</Link></li>)}</ul></section></div></div>;
}
