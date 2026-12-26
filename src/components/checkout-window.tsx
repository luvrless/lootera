"use client";
import { useEffect, useRef } from "react";
import { Wallet, X } from "lucide-react";
/** The checkout window. Closes with the button, Escape or a click beside it. */
export function CheckoutWindow({ title, start, children }: { title: string; start: boolean; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (start && !ref.current?.open) ref.current?.showModal(); }, [start]);
  return <>
    <button type="button" className="btn btn-primary btn-lg w-full sm:w-auto" onClick={() => ref.current?.showModal()}><Wallet className="size-5" aria-hidden />Pay now</button>
    <dialog ref={ref} aria-label={title} onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }} className="m-auto max-h-[calc(100dvh-2rem)] w-[min(460px,calc(100vw-2rem))] overflow-y-auto overscroll-contain rounded-card border border-line-strong bg-surface p-0 text-ink backdrop:bg-black/70">
      <div className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-line bg-surface px-5 py-4"><h2 className="text-lg font-semibold">{title}</h2><button type="button" className="btn btn-ghost btn-sm" aria-label="Close checkout" onClick={() => ref.current?.close()}><X className="size-5" /></button></div>
      <div className="p-5">{children}</div>
    </dialog></>;
}
