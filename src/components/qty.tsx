"use client";
import { startTransition, useActionState } from "react";
import { Minus, Plus, Trash2 } from "lucide-react";
import { setQuantity } from "@/app/actions/market";
export function Quantity({ listing, value, max }: { listing: string; value: number; max: number }) {
  const [s, act, busy] = useActionState(setQuantity, null); const set = (n: number) => { const f = new FormData(); f.set("listing", listing); f.set("quantity", String(n)); startTransition(() => act(f)); };
  return <div className="flex items-center gap-2"><div className="flex items-center rounded-ctl border border-line-strong"><button className="grid size-9 place-items-center hover:bg-raised disabled:opacity-40" disabled={busy || value <= 1} onClick={() => set(value - 1)} aria-label="One less"><Minus className="size-4" /></button><span className="num min-w-8 text-center text-sm" aria-live="polite">{value}</span><button className="grid size-9 place-items-center hover:bg-raised disabled:opacity-40" disabled={busy || value >= max} onClick={() => set(value + 1)} aria-label="One more"><Plus className="size-4" /></button></div><button className="btn btn-ghost btn-sm w-9 px-0" disabled={busy} onClick={() => set(0)} aria-label="Remove from cart"><Trash2 className="size-4" /></button>{s?.error && <span className="text-sm text-bad">{s.error}</span>}</div>;
}
