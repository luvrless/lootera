"use client";
import Link from "@/components/link";
import { usePathname } from "next/navigation";
import { Check, ChevronDown } from "lucide-react";
import { useEffect, useRef } from "react";
/** <details> based so it opens without JavaScript; closes on navigation, outside click and Escape. */
export function Menu({ label, summary, children, className = "", panel = "right-0 w-60" }: { label: string; summary: React.ReactNode; children: React.ReactNode; className?: string; panel?: string }) {
  const ref = useRef<HTMLDetailsElement>(null), path = usePathname();
  useEffect(() => { if (ref.current) ref.current.open = false; }, [path]);
  useEffect(() => {
    const out = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) ref.current.open = false; };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape" && ref.current?.open) { ref.current.open = false; ref.current.querySelector("summary")?.focus(); } };
    document.addEventListener("mousedown", out); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", out); document.removeEventListener("keydown", esc); };
  }, []);
  return <details ref={ref} className={`group/menu relative ${className}`} onClick={(e) => { if (ref.current && (e.target as Element).closest("a")) ref.current.open = false; }}><summary aria-label={label} className="list-none [&::-webkit-details-marker]:hidden">{summary}</summary><div className={`absolute z-50 mt-2 overflow-hidden rounded-card border border-line-strong bg-raised py-1.5 shadow-2xl shadow-black/50 ${panel}`}>{children}</div></details>;
}
export const MenuLink = ({ href, children }: { href: string; children: React.ReactNode }) => <Link href={href} className="block px-4 py-2 text-sm hover:bg-line">{children}</Link>;
/** Chevron that turns when the menu around it is open. */
export const Caret = () => <ChevronDown className="size-4 transition-transform group-open/menu:rotate-180" aria-hidden />;
/** Section links: a sidebar on desktop, and one dropdown on phones. */
export function SideNav({ items, title }: { title: string; items: { href: string; label: string; icon: React.ReactNode; badge?: number; exact?: boolean }[] }) {
  const path = usePathname(), isOn = (i: (typeof items)[number]) => (i.exact ? path === i.href : path === i.href || path.startsWith(i.href + "/")), now = items.find(isOn), waiting = items.reduce((n, i) => n + (i === now ? 0 : (i.badge ?? 0)), 0);
  const badge = (n: number) => <span className="num ml-auto rounded-md bg-accent px-1.5 text-xs leading-5 font-semibold text-accent-ink">{n > 99 ? "99+" : n}</span>;
  const list = <nav aria-label={title} className="flex flex-col gap-1">{items.map((i) => <Link key={i.href} href={i.href} aria-current={isOn(i) ? "page" : undefined} className={`flex min-h-11 items-center gap-2.5 rounded-ctl px-3 text-sm font-medium transition-colors lg:min-h-10 [&_svg]:size-[18px] ${isOn(i) ? "text-ink max-lg:bg-line lg:bg-raised [&_svg]:text-accent" : "text-soft hover:text-ink max-lg:hover:bg-line lg:hover:bg-surface"}`}>{i.icon}{i.label}{!!i.badge && badge(i.badge)}</Link>)}</nav>;
  return <><Menu label={`${title} menu`} className="lg:hidden" panel="inset-x-0 max-h-[70dvh] !overflow-y-auto px-1.5" summary={<span className="flex min-h-12 items-center gap-2.5 rounded-ctl border border-line bg-surface px-3.5 text-sm font-semibold [&_svg]:size-[18px]"><span className="contents [&_svg]:text-accent">{now?.icon}</span>{now?.label ?? title}<span className="ml-auto flex items-center gap-2">{waiting > 0 && badge(waiting)}<Caret /></span></span>}>{list}</Menu><div className="hidden lg:block">{list}</div></>;
}
/** One dropdown instead of a row of filter buttons. */
export function Tabs({ base, value, items, label = "Show" }: { base: string; value: string; items: [string, string][]; label?: string }) {
  const now = items.find(([k]) => k === value) ?? items[0];
  return <Menu label={`${label}: ${now[1]}`} className="mb-4 w-fit" panel="left-0 w-56" summary={<span className="btn btn-plain"><span className="text-faint">{label}</span>{now[1]}<Caret /></span>}>{items.map(([k, l]) => <Link key={k} href={k ? `${base}?status=${k}` : base} aria-current={k === value ? "page" : undefined} className={`flex min-h-10 items-center justify-between px-4 text-sm hover:bg-line ${k === value ? "font-semibold text-accent" : ""}`}>{l}{k === value && <Check className="size-4" aria-hidden />}</Link>)}</Menu>;
}
