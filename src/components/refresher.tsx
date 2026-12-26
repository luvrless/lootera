"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
export function Refresher({ ms }: { ms: number }) { const r = useRouter(); useEffect(() => { const t = setInterval(() => { if (!document.hidden) r.refresh(); }, ms); return () => clearInterval(t); }, [ms, r]); return null; }
