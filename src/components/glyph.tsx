/** Drawn marks for categories. Our own shapes, so no publisher artwork is used. */
const P: Record<string, React.ReactNode> = {
  tilt: <g transform="rotate(14 32 32)"><rect x="10" y="10" width="44" height="44" rx="3" /><rect x="26" y="26" width="12" height="12" fill="var(--g)" /></g>,
  chevron: <><path d="M32 6 56 22v12L32 20 8 34V22z" /><path d="M32 28 56 44v12L32 42 8 56V44z" opacity=".55" /></>,
  blocks: <><path d="M8 8h22v22H8z" /><path d="M34 34h22v22H34z" /><path d="M34 8h22v22H34z" opacity=".45" /><path d="M8 34h22v22H8z" opacity=".7" /></>,
  shard: <><path d="M6 10h14l24 44H30z" /><path d="M58 10v24l-9 10-9-17z" opacity=".6" /></>,
  rings: <><circle cx="40" cy="24" r="18" /><circle cx="40" cy="24" r="8" fill="var(--g)" /><path d="M4 40l24-8 6 12-22 12z" opacity=".6" /></>,
  road: <><path d="M20 6h24l16 52H4z" opacity=".5" /><path d="M29 10h6v10h-6zM28 27h8v11h-8zM27 45h10v13H27z" /></>,
  rune: <><path d="M32 4 58 32 32 60 6 32z" opacity=".5" /><path d="M32 16 46 32 32 48 18 32z" /></>,
  wave: <><path d="M10 14c12-8 32-8 44 0 6 12 6 24 2 36-8-2-12-6-14-10H22c-2 4-6 8-14 10-4-12-4-24 2-36z" /><circle cx="24" cy="29" r="5" fill="var(--g)" /><circle cx="40" cy="29" r="5" fill="var(--g)" /></>,
  card: <><rect x="4" y="14" width="56" height="36" rx="5" /><path d="M4 23h56v7H4zM12 38h16v5H12z" fill="var(--g)" /></>,
  loop: <><path d="M32 6a26 26 0 1 0 26 26H46a14 14 0 1 1-14-14z" /><path d="M34 2 54 12 34 24z" opacity=".65" /></>,
  key: <><circle cx="21" cy="32" r="16" /><circle cx="21" cy="32" r="6" fill="var(--g)" /><path d="M36 27h24v10h-6v8h-8v-8H36z" opacity=".7" /></>,
  spark: <><path d="M32 4c3 18 10 25 28 28-18 3-25 10-28 28C29 42 22 35 4 32c18-3 25-10 28-28z" /></>,
  cube: <><path d="M32 6 56 19 32 32 8 19z" /><path d="M8 23l22 12v23L8 46z" opacity=".7" /><path d="M56 23 34 35v23l22-12z" opacity=".45" /></>,
};
export const GLYPHS = Object.keys(P);
export function Glyph({ name, className }: { name: string; className?: string }) {
  return <svg viewBox="0 0 64 64" fill="currentColor" aria-hidden className={className} style={{ "--g": "oklch(0.31 0.065 var(--h))" } as React.CSSProperties}>{P[name] ?? P.cube}</svg>;
}
export function Tile({ hue, glyph, className = "", size = "w-1/2" }: { hue: number; glyph: string; className?: string; size?: string }) {
  return <div className={`tile tile-hover grid place-items-center overflow-hidden ${className}`} style={{ "--h": hue } as React.CSSProperties}><Glyph name={glyph} className={`glyph ${size}`} /></div>;
}
export function Logo({ className = "" }: { className?: string }) {
  return <span className={`inline-flex items-center gap-2.5 text-lg font-bold tracking-tight ${className}`}><svg viewBox="0 0 32 32" className="size-7" aria-hidden><rect width="32" height="32" rx="8" fill="#8fcaf0" /><path d="M9 7h5v13h9v5H9zM18 7h5v5h-5z" fill="#0b1a25" /></svg>Lootera</span>;
}
