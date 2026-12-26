"use client";
import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
/** Brings a result into view when it replaces a longer panel, but only right after the change. */
export function Arrived({ at }: { at: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => { if (Date.now() - new Date(at).getTime() < 20_000) ref.current?.scrollIntoView({ block: "center" }); }, [at]);
  return <span ref={ref} aria-hidden />;
}
export function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, set] = useState(false);
  return <button type="button" className="btn btn-plain btn-sm shrink-0" aria-label={`Copy ${label}`} onClick={async () => { try { await navigator.clipboard.writeText(text); set(true); setTimeout(() => set(false), 1800); } catch { /* the text stays selectable */ } }}>{done ? <Check className="size-4 text-good" /> : <Copy className="size-4" />}{done ? "Copied" : "Copy"}</button>;
}
