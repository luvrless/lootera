import Link from "@/components/link";
import { PackageSearch } from "lucide-react";
import { search } from "@/server/catalog";
import { num } from "@/lib/format";
import { Filters } from "./filters";
import { Empty, Grid, Pager } from "./ui";
export async function Results({ base, v, category }: { base: string; v: Record<string, string>; category?: string }) {
  const c = (s?: string) => { const n = Math.round(Number(s) * 100); return Number.isFinite(n) && n > 0 ? Math.min(n, 2_000_000_000) : undefined; };
  const r = await search({ q: v.q?.slice(0, 80), category, min: c(v.min), max: c(v.max), rating: Number(v.rating) || undefined, instant: v.instant === "1", stock: v.stock === "1", sort: v.sort, page: Math.min(Number(v.page) || 1, 100_000) });
  return <div className="grid items-start gap-6 lg:grid-cols-[230px_minmax(0,1fr)]"><Filters base={base} v={v} /><div><p className="num mb-3 text-sm text-faint" aria-live="polite">{num(r.total)} {r.total === 1 ? "listing" : "listings"}</p>
    {r.items.length ? <Grid items={r.items} /> : <div className="card"><Empty icon={<PackageSearch />} title={v.q ? `Nothing matches "${v.q}"` : "No listings here yet"} action={<div className="flex flex-wrap justify-center gap-2"><Link className="btn btn-plain" href="/browse">Browse everything</Link><Link className="btn btn-primary" href="/sell">Sell the first one</Link></div>}>{v.q ? "Try a shorter search or remove a filter." : "This shelf opens as soon as a reviewed seller stocks it."}</Empty></div>}
    <Pager page={r.page} pages={r.pages} href={(p) => `${base}?${new URLSearchParams({ ...v, page: String(p) })}`} /></div></div>;
}
