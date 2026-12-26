"use client";
import { useState } from "react";
export function Gallery({ images, title }: { images: string[]; title: string }) {
  const [i, set] = useState(0);
  return <div><div className="aspect-[4/3] overflow-hidden rounded-card border border-line bg-surface"><img src={`/api/files/${images[i]}`} alt={`${title}, image ${i + 1}`} className="size-full object-contain" /></div>{images.length > 1 && <div className="mt-3 flex gap-2">{images.map((x, n) => <button key={x} onClick={() => set(n)} aria-label={`Show image ${n + 1}`} aria-pressed={n === i} className={`size-16 overflow-hidden rounded-ctl border-2 ${n === i ? "border-accent" : "border-transparent opacity-70 hover:opacity-100"}`}><img src={`/api/files/${x}`} alt="" className="size-full object-cover" /></button>)}</div>}</div>;
}
