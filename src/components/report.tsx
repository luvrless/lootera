"use client";
import { useRef } from "react";
import { Flag, X } from "lucide-react";
import { report } from "@/app/actions/market";
import { Form } from "./form";
export function Report({ type, target, label = "Report", className = "btn btn-ghost btn-sm" }: { type: string; target: string; label?: string; className?: string }) {
  const d = useRef<HTMLDialogElement>(null);
  return <><button type="button" className={className} onClick={() => d.current?.showModal()}><Flag className="size-4" aria-hidden />{label}</button>
    <dialog ref={d} aria-label="Report" className="m-auto w-[min(440px,92vw)] rounded-card border border-line-strong bg-surface p-5 text-ink backdrop:bg-black/70"><div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-semibold">Report this {type}</h2><button className="btn btn-ghost btn-sm w-8 px-0" aria-label="Close" onClick={() => d.current?.close()}><X className="size-4" /></button></div>
      <Form action={report} submit="Send report" reset><input type="hidden" name="type" value={type} /><input type="hidden" name="target" value={target} /><label className="block"><span className="label">Reason</span><select name="category" className="field"><option value="fraud">Fraud or scam</option><option value="misleading">Misleading description</option><option value="prohibited">Prohibited product</option><option value="harassment">Harassment</option><option value="spam">Spam</option><option value="other">Something else</option></select></label><label className="block"><span className="label">What happened?</span><textarea name="body" className="field" required minLength={10} maxLength={3000} /></label></Form></dialog></>;
}
