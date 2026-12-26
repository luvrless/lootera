import Link from "next/link";
import { Glyph, Logo } from "@/components/glyph";
const T: [number, string][] = [[8, "tilt"], [212, "rings"], [128, "blocks"], [350, "shard"], [38, "road"], [186, "rune"], [268, "chevron"], [162, "loop"], [322, "card"]];
export default function Auth({ children }: { children: React.ReactNode }) {
  return <div className="grid min-h-screen lg:grid-cols-[1fr_minmax(0,46%)]"><main className="flex flex-col px-5 py-6 sm:px-10"><Link href="/" aria-label="Lootera home"><Logo /></Link><div className="mx-auto my-auto w-full max-w-[400px] py-10">{children}</div></main><div aria-hidden className="hidden grid-cols-3 grid-rows-3 gap-3 p-3 lg:grid">{T.map(([h, g]) => <div key={g} className="tile grid place-items-center rounded-card" style={{ "--h": h } as React.CSSProperties}><Glyph name={g} className="w-2/5" /></div>)}</div></div>;
}
