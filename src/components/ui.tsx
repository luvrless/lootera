import Link from "@/components/link";
import { BadgeCheck, ChevronRight, Star, Zap } from "lucide-react";
import { Tile } from "./glyph";
import { minutesLabel, money, num, ORDER_LABEL } from "@/lib/format";
import type { ListingCard } from "@/server/catalog";

export function PageHead({ title, sub, children, crumbs }: { title: string; sub?: React.ReactNode; children?: React.ReactNode; crumbs?: [string, string][] }) {
  return (
    <div className="mb-6">
      {crumbs && <Crumbs items={crumbs} />}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0"><h1 className="text-2xl font-semibold sm:text-[28px]">{title}</h1>{sub && <p className="mt-1 max-w-[62ch] text-soft">{sub}</p>}</div>
        {children && <div className="flex flex-wrap gap-2">{children}</div>}
      </div>
    </div>
  );
}
export function Crumbs({ items }: { items: [string, string][] }) {
  return <nav aria-label="Breadcrumb" className="mb-3 flex flex-wrap items-center gap-1 text-[13px] text-faint">{items.map(([l, h], i) => <span key={h + i} className="inline-flex items-center gap-1">{i > 0 && <ChevronRight className="size-3.5" aria-hidden />}{h ? <Link href={h} className="hover:text-ink">{l}</Link> : <span className="text-soft">{l}</span>}</span>)}</nav>;
}
const TONE: Record<string, string> = { good: "bg-good-dim text-good", warn: "bg-warn-dim text-warn", bad: "bg-bad-dim text-bad", info: "bg-accent-dim text-accent", plain: "bg-raised text-soft" };
export function Pill({ tone = "plain", children }: { tone?: keyof typeof TONE | string; children: React.ReactNode }) {
  return <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[13px] font-medium whitespace-nowrap ${TONE[tone] ?? TONE.plain}`}>{children}</span>;
}
const STATUS_TONE: Record<string, string> = {
  paid: "warn", delivered: "info", completed: "good", disputed: "bad", refunded: "plain", cancelled: "plain", active: "good", approved: "good", suspended: "bad", rejected: "bad", pending: "warn", under_review: "info", info_required: "warn", open: "warn",
  awaiting_response: "info", in_progress: "info", escalated: "bad", resolved: "good", reviewing: "info", failed: "bad", sent: "good", queued: "warn", transferred: "good", eligible: "info", held: "warn", paused: "plain", removed: "bad", draft: "plain", deleted: "plain",
  waiting_seller: "warn", waiting_buyer: "warn", resolved_buyer: "good", resolved_seller: "good", resolved_split: "good", urgent: "bad", high: "warn", succeeded: "good", staff: "info", ai: "good",
};
export const Status = ({ s, label }: { s: string; label?: string }) => <Pill tone={STATUS_TONE[s] ?? "plain"}>{label ?? ORDER_LABEL[s] ?? (s.charAt(0).toUpperCase() + s.slice(1)).replace(/_/g, " ")}</Pill>;
export function Empty({ title, children, action, icon }: { title: string; children?: React.ReactNode; action?: React.ReactNode; icon?: React.ReactNode }) {
  return <div className="flex flex-col items-center px-6 py-14 text-center">{icon && <div className="mb-3 text-faint [&_svg]:size-7">{icon}</div>}<p className="font-semibold">{title}</p>{children && <p className="mt-1 max-w-[46ch] text-sm text-soft">{children}</p>}{action && <div className="mt-5">{action}</div>}</div>;
}
export function Stat({ label, value, sub, href }: { label: string; value: React.ReactNode; sub?: React.ReactNode; href?: string }) {
  const inner = <><p className="text-[13px] text-faint">{label}</p><p className="num mt-1 text-2xl font-semibold tracking-tight">{value}</p>{sub && <p className="mt-0.5 text-[13px] text-soft">{sub}</p>}</>;
  return href ? <Link href={href} className="card block p-4 transition-colors hover:border-line-strong hover:bg-raised">{inner}</Link> : <div className="card p-4">{inner}</div>;
}
export function Section({ title, action, children, className = "" }: { title: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return <section className={`card overflow-hidden ${className}`}><div className="flex min-h-13 items-center justify-between gap-3 border-b border-line px-4 py-2 sm:px-5"><h2 className="font-semibold">{title}</h2>{action}</div>{children}</section>;
}
export const Rows = ({ items }: { items: [React.ReactNode, React.ReactNode][] }) => <dl className="divide-y divide-line">{items.map(([a, b], i) => <div key={i} className="flex items-start justify-between gap-6 px-4 py-3 text-sm sm:px-5"><dt className="text-faint">{a}</dt><dd className="min-w-0 text-right break-words">{b}</dd></div>)}</dl>;
export function Stars({ value, count }: { value: number | null; count?: number }) {
  if (!value) return <span className="text-[13px] text-faint">No reviews yet</span>;
  return <span className="num inline-flex items-center gap-1 text-[13px] text-soft"><Star className="size-3.5 fill-warn text-warn" aria-hidden /><span className="font-medium text-ink">{value.toFixed(1)}</span>{count !== undefined && <span>({num(count)})</span>}<span className="sr-only"> out of 5</span></span>;
}
export function Avatar({ name, file, className = "size-9 text-sm" }: { name: string; file?: string | null; className?: string }) {
  if (file) return <img src={`/api/files/${file}`} alt="" className={`shrink-0 rounded-full object-cover ${className}`} />;
  let h = 0; for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
  return <span aria-hidden className={`tile grid shrink-0 place-items-center rounded-full font-semibold uppercase ${className}`} style={{ "--h": h } as React.CSSProperties}>{name[0]}</span>;
}
export const SELLER_BADGES: Record<string, string> = { verified: "Verified seller", trusted: "Trusted seller", top: "Top seller" };
export function SellerName({ name, badges }: { name: string; badges: string[] }) {
  return <span className="inline-flex min-w-0 items-center gap-1"><span className="truncate">{name}</span>{badges.includes("verified") && <BadgeCheck className="size-4 shrink-0 text-accent" aria-label="Verified seller" />}</span>;
}
export function ProductCard({ l }: { l: ListingCard }) {
  return (
    <Link href={`/listing/${l.id}`} className="group card flex flex-col overflow-hidden transition-colors hover:border-line-strong hover:bg-raised">
      {l.image ? <div className="aspect-[4/3] overflow-hidden bg-raised"><img src={`/api/files/${l.image}`} alt="" loading="lazy" className="size-full object-cover" /></div> : <Tile hue={l.hue} glyph={l.glyph} className="aspect-[4/3]" size="w-[34%]" />}
      <div className="flex flex-1 flex-col p-3.5">
        <p className="truncate text-[13px] text-faint">{l.game ? `${l.game}, ${l.category}` : l.category}</p>
        <h3 className="mt-0.5 line-clamp-2 min-h-[2.8em] leading-snug font-medium tracking-normal">{l.title}</h3>
        <div className="mt-2 flex items-center justify-between gap-2 text-[13px] text-soft"><SellerName name={l.seller} badges={l.badges} /><Stars value={l.rating} /></div>
        <div className="mt-3 flex items-end justify-between gap-2 border-t border-line pt-3">
          <span className="num text-lg font-semibold">{money(l.price_cents, l.currency)}</span>
          {l.stock === 0 ? <span className="text-[13px] text-faint">Sold out</span> : <span className={`inline-flex items-center gap-1 text-[13px] ${l.delivery === "instant" ? "text-good" : "text-soft"}`}>{l.delivery === "instant" && <Zap className="size-3.5" aria-hidden />}{l.delivery === "instant" ? "Instant" : minutesLabel(l.delivery_minutes)}</span>}
        </div>
      </div>
    </Link>
  );
}
export const Grid = ({ items }: { items: ListingCard[] }) => <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">{items.map((l) => <ProductCard key={l.id} l={l} />)}</div>;
export function Pager({ page, pages, href }: { page: number; pages: number; href: (p: number) => string }) {
  if (pages <= 1) return null;
  return <nav aria-label="Pages" className="mt-6 flex items-center justify-center gap-3 text-sm">{page > 1 ? <Link className="btn btn-plain btn-sm" href={href(page - 1)}>Previous</Link> : null}<span className="num text-soft">Page {page} of {pages}</span>{page < pages ? <Link className="btn btn-plain btn-sm" href={href(page + 1)}>Next</Link> : null}</nav>;
}
export function Field({ label, hint, children }: { label: string; hint?: React.ReactNode; children: React.ReactNode }) {
  return <label className="block"><span className="label">{label}</span>{children}{hint && <span className="hint block">{hint}</span>}</label>;
}
