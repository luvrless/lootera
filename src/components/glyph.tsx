import { Blocks, CreditCard, Gamepad2, Gem, Gift, Headset, KeyRound, Music, Package, Repeat, Sparkles, Swords, Trophy, type LucideIcon } from "lucide-react";
import { BRANDS } from "./brands";
/** Everyday categories use Lucide icons; games and apps use their own logo. */
const ICONS: Record<string, LucideIcon> = { gift: Gift, card: CreditCard, repeat: Repeat, key: KeyRound, headset: Headset, gamepad: Gamepad2, package: Package, gem: Gem, swords: Swords, trophy: Trophy, blocks: Blocks, music: Music, sparkles: Sparkles };
// The grass block, drawn on a grid of pixels like the original. [x, y, width, height, color] on each face of the cube.
type Px = [number, number, number, number, string];
const TOP: Px[] = [[0, 0, 8, 8, "#6fae3c"], [1, 1, 2, 1, "#82c44a"], [5, 0, 2, 1, "#5d9730"], [3, 3, 2, 2, "#82c44a"], [0, 5, 1, 2, "#5d9730"], [6, 5, 1, 2, "#82c44a"], [2, 6, 2, 1, "#5d9730"], [7, 2, 1, 2, "#5d9730"]];
const SIDE: Px[] = [[0, 0, 8, 8, "#86603f"], [1, 4, 2, 1, "#6d4c30"], [5, 3, 1, 2, "#9a7350"], [3, 6, 2, 1, "#6d4c30"], [6, 6, 1, 1, "#9a7350"], [0, 6, 1, 1, "#9a7350"], [0, 0, 8, 2, "#6fae3c"], [1, 2, 1, 1, "#6fae3c"], [4, 2, 2, 1, "#6fae3c"], [7, 2, 1, 2, "#6fae3c"], [2, 0, 2, 1, "#82c44a"]];
const Face = ({ m, px, shade = 0 }: { m: string; px: Px[]; shade?: number }) => <g transform={m} shapeRendering="crispEdges">{px.map(([x, y, w, h, c], i) => <rect key={i} x={x} y={y} width={w + 0.04} height={h + 0.04} fill={c} />)}{shade > 0 && <rect width="8" height="8" fill="#000" opacity={shade} />}</g>;
const GrassBlock = ({ className }: { className?: string }) => <svg viewBox="0 0 24 24" aria-hidden className={className}><Face m="matrix(1.25 .625 -1.25 .625 12 1.5)" px={TOP} /><Face m="matrix(1.25 .625 0 1.4 2 6.5)" px={SIDE} shade={0.12} /><Face m="matrix(1.25 -.625 0 1.4 12 11.5)" px={SIDE} shade={0.32} /></svg>;
/** The same block as plain SVG, for link images. */
export const grassSvg = () => ([["matrix(1.25 .625 -1.25 .625 12 1.5)", TOP, 0], ["matrix(1.25 .625 0 1.4 2 6.5)", SIDE, 0.12], ["matrix(1.25 -.625 0 1.4 12 11.5)", SIDE, 0.32]] as [string, Px[], number][]).map(([m, px, sh]) => `<g transform="${m}">${px.map(([x, y, w, h, c]) => `<rect x="${x}" y="${y}" width="${w + 0.04}" height="${h + 0.04}" fill="${c}"/>`).join("")}${sh ? `<rect width="8" height="8" fill="#000" opacity="${sh}"/>` : ""}</g>`).join("");
export const GLYPHS = [...Object.keys(BRANDS), "minecraft", ...Object.keys(ICONS)];
export function Glyph({ name, className }: { name: string; className?: string }) {
  if (name === "minecraft") return <GrassBlock className={className} />;
  const b = BRANDS[name]; if (b) return <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className={className}><path d={b.d} /></svg>;
  const I = ICONS[name] ?? Gamepad2; return <I aria-hidden strokeWidth={1.6} className={className} />;
}
/** Brand color for a game, otherwise the category's own hue. */
export function tileStyle(hue: number, glyph: string) { const b = name(glyph); return { "--h": hue, ...(b ? { "--tb": b.bg, "--tc": b.fg } : {}) } as React.CSSProperties; }
const name = (g: string) => (g === "minecraft" ? { bg: "#24381a", fg: "#ffffff" } : BRANDS[g]);
export function Tile({ hue, glyph, className = "", size = "w-1/2" }: { hue: number; glyph: string; className?: string; size?: string }) {
  return <div className={`tile tile-hover grid place-items-center overflow-hidden ${className}`} style={tileStyle(hue, glyph)}><Glyph name={glyph} className={`glyph h-auto ${size}`} /></div>;
}
export function Logo({ className = "" }: { className?: string }) {
  return <span className={`display inline-flex items-center gap-2 text-[23px] leading-none ${className}`}><img src="/brand/mark.svg" alt="" width={36} height={36} className="size-9" />Lootera</span>;
}
