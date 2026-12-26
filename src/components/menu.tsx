"use client";
import Link from "@/components/link";
import { usePathname } from "next/navigation";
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
  return <details ref={ref} className={`relative ${className}`}><summary aria-label={label} className="list-none [&::-webkit-details-marker]:hidden">{summary}</summary><div className={`absolute z-50 mt-2 overflow-hidden rounded-card border border-line-strong bg-raised py-1.5 shadow-2xl shadow-black/50 ${panel}`}>{children}</div></details>;
}
export const MenuLink = ({ href, children }: { href: string; children: React.ReactNode }) => <Link href={href} className="block px-4 py-2 text-sm hover:bg-line">{children}</Link>;
export function SideNav({ items, title }: { title: string; items: { href: string; label: string; icon: React.ReactNode; badge?: number; exact?: boolean }[] }) {
  const path = usePathname();
  return <nav aria-label={title} className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:-mx-6 sm:px-6 lg:mx-0 lg:flex-col lg:overflow-visible lg:p-0">{items.map((i) => { const on = i.exact ? path === i.href : path === i.href || path.startsWith(i.href + "/"); return <Link key={i.href} href={i.href} aria-current={on ? "page" : undefined} className={`flex min-h-10 shrink-0 items-center gap-2.5 rounded-ctl px-3 text-sm font-medium transition-colors [&_svg]:size-[18px] ${on ? "bg-raised text-ink [&_svg]:text-accent" : "text-soft hover:bg-surface hover:text-ink"}`}>{i.icon}{i.label}{!!i.badge && <span className="num ml-auto rounded-md bg-accent px-1.5 text-xs leading-5 font-semibold text-accent-ink">{i.badge > 99 ? "99+" : i.badge}</span>}</Link>; })}</nav>;
}
