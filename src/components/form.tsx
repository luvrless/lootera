"use client";
import { startTransition, useActionState, useEffect, useRef } from "react";
import { CircleAlert, CircleCheck, LoaderCircle } from "lucide-react";
export type Result = { ok?: string; error?: string; data?: unknown } | null;
export type Action = (prev: Result, form: FormData) => Promise<Result>;
/** Every mutation goes through this: keeps typed values on error, blocks double submits, announces the outcome. */
export function Form({ action, children, submit, tone = "primary", className = "space-y-4", confirm, reset, onDone, inline, size = "", disabled, second }: {
  action: Action; children?: React.ReactNode; submit: React.ReactNode; tone?: "primary" | "plain" | "bad" | "ghost"; className?: string; confirm?: string; reset?: boolean; onDone?: (r: NonNullable<Result>) => void; inline?: boolean; size?: "" | "sm" | "lg" | "full"; disabled?: boolean; /** A second way to submit the same fields. */ second?: { label: string; name: string; value: string };
}) {
  const [state, dispatch, pending] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  const done = useRef(onDone); done.current = onDone;
  useEffect(() => { if (state && !state.error) { if (reset) ref.current?.reset(); done.current?.(state); } }, [state, reset]);
  return (
    <form ref={ref} className={className} onSubmit={(e) => { e.preventDefault(); if (pending || (confirm && !window.confirm(confirm))) return; const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter); startTransition(() => dispatch(data)); }}>
      {children}
      <div className={inline ? "contents" : "flex flex-col items-start gap-3"}>
        <div className={inline ? "contents" : size === "full" ? "w-full space-y-2.5" : "flex flex-wrap gap-2"}>
        <button className={`btn btn-${tone} ${size === "full" ? "btn-lg w-full" : size ? `btn-${size}` : ""}`} disabled={pending || disabled}>{pending && <LoaderCircle className="size-4 animate-spin" aria-hidden />}{submit}</button>
        {second && <button name={second.name} value={second.value} className={`btn btn-plain ${size === "full" ? "btn-lg w-full" : ""}`} disabled={pending || disabled}>{second.label}</button>}
        </div>
        <div aria-live="polite" className={inline ? "basis-full empty:hidden" : "empty:hidden"}>
          {state?.error && <p className="flex items-start gap-2 text-sm text-bad"><CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />{state.error}</p>}
          {state?.ok && <p className="flex items-start gap-2 text-sm text-good"><CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden />{state.ok}</p>}
        </div>
      </div>
    </form>
  );
}
