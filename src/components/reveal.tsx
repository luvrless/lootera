"use client";
import { useState } from "react";
import { Copy, Eye } from "lucide-react";
export function Reveal({ text }: { text: string }) {
  const [on, set] = useState(false), [c, setC] = useState(false);
  return on ? <div><pre className="num max-h-80 overflow-auto rounded-ctl border border-line bg-bg p-4 font-mono text-sm break-words whitespace-pre-wrap">{text}</pre><button className="btn btn-plain btn-sm mt-3" onClick={() => navigator.clipboard.writeText(text).then(() => setC(true))}><Copy className="size-4" />{c ? "Copied" : "Copy"}</button></div> : <button className="btn btn-plain w-full py-6" onClick={() => set(true)}><Eye className="size-4" />Show delivery details</button>;
}
