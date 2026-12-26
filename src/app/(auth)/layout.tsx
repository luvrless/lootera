import Link from "@/components/link";
import { Glyph, Logo, tileStyle } from "@/components/glyph";
const T: [number, string][] = [[8, "roblox"], [212, "steam"], [128, "minecraft"], [350, "valorant"], [38, "rockstar"], [186, "leagueoflegends"], [268, "fortnite"], [236, "discord"], [322, "gift"]];
export default function Auth({ children }: { children: React.ReactNode }) {
  return <div className="grid min-h-screen lg:grid-cols-[1fr_minmax(0,46%)]"><main className="flex flex-col px-5 py-6 sm:px-10"><Link href="/" aria-label="Lootera home"><Logo /></Link><div className="mx-auto my-auto w-full max-w-[400px] py-10">{children}</div></main><div aria-hidden className="hidden grid-cols-3 grid-rows-3 gap-3 p-3 lg:grid">{T.map(([h, g]) => <div key={g} className="tile grid place-items-center rounded-card" style={tileStyle(h, g)}><Glyph name={g} className="h-auto w-[38%]" /></div>)}</div></div>;
}
