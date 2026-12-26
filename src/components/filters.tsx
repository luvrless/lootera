"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, SlidersHorizontal } from "lucide-react";
export function Filters({ base, v }: { base: string; v: Record<string, string> }) {
  const router = useRouter(); const [open, setOpen] = useState(false); const used = ["min", "max", "rating", "instant", "stock"].filter((k) => v[k]).length;
  const apply = (form: HTMLFormElement) => { const p = new URLSearchParams(); for (const [k, x] of new FormData(form)) if (x) p.set(k, String(x)); router.push(`${base}${p.size ? `?${p}` : ""}`, { scroll: false }); };
  const Check = ({ n, l }: { n: string; l: string }) => <label className="flex min-h-9 items-center gap-2.5 text-sm"><input type="checkbox" name={n} value="1" defaultChecked={v[n] === "1"} className="size-4 accent-accent" />{l}</label>;
  return <div className="card lg:contents"><button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="filters" className="flex w-full items-center gap-2 p-4 text-sm font-semibold lg:hidden"><SlidersHorizontal className="size-4" aria-hidden />Sort and filter{used > 0 && <span className="text-accent">{used} on</span>}<ChevronDown className={`ml-auto size-4 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden /></button>
    <form id="filters" key={JSON.stringify(v)} className={`${open ? "" : "max-lg:hidden"} space-y-5 p-4 pt-0 lg:card lg:sticky lg:top-24 lg:p-4`} onChange={(e) => { if ((e.target as unknown as HTMLInputElement).type !== "number") apply(e.currentTarget); }} onSubmit={(e) => { e.preventDefault(); apply(e.currentTarget); }}>
      {v.q && <input type="hidden" name="q" value={v.q} />}
      <label className="block"><span className="label">Sort by</span><select name="sort" defaultValue={v.sort ?? "popular"} className="field"><option value="popular">Most popular</option><option value="newest">Newest</option><option value="cheapest">Price, low to high</option><option value="priciest">Price, high to low</option></select></label>
      <fieldset><legend className="label">Price in euros</legend><div className="flex items-center gap-2"><input name="min" type="number" min="0" step="0.01" defaultValue={v.min} placeholder="From" aria-label="Lowest price" className="field" /><input name="max" type="number" min="0" step="0.01" defaultValue={v.max} placeholder="To" aria-label="Highest price" className="field" /></div></fieldset>
      <label className="block"><span className="label">Seller rating</span><select name="rating" defaultValue={v.rating ?? ""} className="field"><option value="">Any</option><option value="4.5">4.5 and up</option><option value="4">4 and up</option><option value="3">3 and up</option></select></label>
      <div><Check n="instant" l="Instant delivery" /><Check n="stock" l="In stock only" /></div>
      <div className="flex gap-2"><button className="btn btn-plain btn-sm flex-1">Apply price</button><button type="button" className="btn btn-ghost btn-sm" onClick={() => router.push(v.q ? `${base}?q=${encodeURIComponent(v.q)}` : base)}>Clear</button></div>
    </form></div>;
}
