"use client";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { href as absoluteOrPath } from "@/lib/sites";
import { Clock, Search } from "lucide-react";
type S = { href: string; label: string; kind: string };
const KEY = "lt-search";
export function SearchBox({ large, initial = "" }: { large?: boolean; initial?: string }) {
  const [term, setTerm] = useState(initial), [items, setItems] = useState<S[]>([]), [history, setHistory] = useState<string[]>([]), [show, setShow] = useState(false), [at, setAt] = useState(-1);
  const router = useRouter(), id = useId(), box = useRef<HTMLFormElement>(null);
  useEffect(() => { try { setHistory(JSON.parse(localStorage.getItem(KEY) ?? "[]")); } catch { /* storage unavailable */ } }, []);
  useEffect(() => {
    if (term.trim().length < 2) { setItems([]); return; }
    const c = new AbortController();
    const t = setTimeout(() => fetch(`/api/suggest?q=${encodeURIComponent(term)}`, { signal: c.signal }).then((r) => r.json()).then((d) => { setItems(d.items); setAt(-1); }).catch(() => {}), 160);
    return () => { clearTimeout(t); c.abort(); };
  }, [term]);
  useEffect(() => { const f = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setShow(false); }; document.addEventListener("mousedown", f); return () => document.removeEventListener("mousedown", f); }, []);
  const list: S[] = term.trim().length < 2 ? history.map((h) => ({ href: `/browse?q=${encodeURIComponent(h)}`, label: h, kind: "" })) : items;
  const go = (href: string) => { setShow(false); router.push(absoluteOrPath(href)); };
  const submit = () => {
    if (at >= 0 && list[at]) return go(list[at].href);
    const t = term.trim(); if (!t) return go("/browse");
    const h = [t, ...history.filter((x) => x !== t)].slice(0, 6); setHistory(h); try { localStorage.setItem(KEY, JSON.stringify(h)); } catch { /* storage unavailable */ }
    go(`/browse?q=${encodeURIComponent(t)}`);
  };
  return (
    <form ref={box} role="search" className="relative w-full" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <Search className={`pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-faint ${large ? "size-5" : "size-4"}`} aria-hidden />
      <input value={term} onChange={(e) => { setTerm(e.target.value); setShow(true); }} onFocus={() => setShow(true)} onKeyDown={(e) => { if (e.key === "ArrowDown") { e.preventDefault(); setAt((i) => Math.min(i + 1, list.length - 1)); } else if (e.key === "ArrowUp") { e.preventDefault(); setAt((i) => Math.max(i - 1, -1)); } else if (e.key === "Escape") setShow(false); }}
        role="combobox" aria-expanded={show && list.length > 0} aria-controls={id} aria-activedescendant={at >= 0 ? `${id}-${at}` : undefined} aria-label="Search products and games" autoComplete="off" placeholder="Search a game, item or key" className={`field ${large ? "h-14 pr-28 pl-11 text-base" : "pl-10"}`} />
      {large && <button className="btn btn-primary absolute top-2 right-2">Search</button>}
      {show && list.length > 0 && <ul id={id} role="listbox" className="absolute inset-x-0 top-full z-50 mt-2 overflow-hidden rounded-card border border-line-strong bg-raised py-1.5 shadow-2xl shadow-black/50">
        {list.map((s, i) => <li key={s.href + i} id={`${id}-${i}`} role="option" aria-selected={i === at} onMouseEnter={() => setAt(i)} onMouseDown={(e) => { e.preventDefault(); go(s.href); }} className={`flex cursor-pointer items-center gap-3 px-3.5 py-2 text-sm ${i === at ? "bg-line" : ""}`}>{!s.kind && <Clock className="size-4 text-faint" aria-hidden />}<span className="flex-1 truncate">{s.label}</span><span className="text-[13px] text-faint">{s.kind}</span></li>)}
      </ul>}
    </form>
  );
}
