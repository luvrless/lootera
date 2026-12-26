import sharp from "sharp";
import { BRANDS } from "@/components/brands";
import { grassSvg } from "@/components/glyph";
import { OG } from "@/lib/og-pages";
import { labelFor } from "@/lib/sites";
import { banner, C, card, cat, DEFS, font, heart, letters, path, place, png, sticker, width, wrap, zzz, type Shape } from "./brand-art";
import { ICON_PATHS } from "./og-icons";
type Spec = { label: string; title: string; card: string; line: string; tone: "pc" | "pp"; icon?: string; brand?: string; photo?: Buffer };
const tile = (inner: string, bg = C.char): Shape => ({ cut: `<rect width="150" height="150" rx="34"/>`, art: `<rect width="150" height="150" rx="34" fill="${bg}"/>${inner}` });
function badge(s: Spec): Shape {
  const b = s.brand ? BRANDS[s.brand] : null;
  if (s.brand === "minecraft") return tile(`<g transform="translate(27 27) scale(4)">${grassSvg()}</g>`, "#24381a");
  if (b) return tile(`<g transform="translate(31 31) scale(3.67)" fill="${b.fg}"><path d="${b.d}"/></g>`, b.bg);
  return tile(`<g transform="translate(33 33) scale(3.5)" fill="none" stroke="${C.pink}" stroke-width="2.1">${ICON_PATHS[s.icon ?? ""] ?? ICON_PATHS.gamepad}</g>`);
}
/** 1200 x 630, the size link previews use. */
export async function draw(s: Spec) {
  const f = font(); let size = 132, lines = wrap(f.fat, s.title, size, 880, 1);
  if (lines[0] !== s.title.replace(/\s+/g, " ").trim()) { size = 92; lines = wrap(f.fat, s.title, size, 860, 2); }
  const first = lines.length > 1 ? 188 : 218, end = first + (lines.length - 1) * size * 1.08, k = card(s.card, s.line, 560, 36), ky = Math.min(end + 62, 596 - k.h);
  const title = lines.map((l, i) => letters(path(f.fat, l, 70, first + i * size * 1.08, size), s.tone));
  const lab = s.label, lw = width(f.sans, lab, 25);
  let side: Shape[], over = "";
  if (s.photo) {
    const img = await sharp(s.photo).resize(400, 300, { fit: "cover" }).jpeg({ quality: 86 }).toBuffer();
    side = [place({ cut: `<rect width="400" height="300" rx="26"/>`, art: `<clipPath id="ph"><rect width="400" height="300" rx="26"/></clipPath><image width="400" height="300" clip-path="url(#ph)" href="data:image/jpeg;base64,${img.toString("base64")}"/>` }, "translate(730 262) rotate(3)")];
    over = sticker([place(cat, "translate(676 470) scale(.4)")], 40, [6, 7], "kc");
  } else side = [place(cat, "translate(700 296) scale(.8)"), place(zzz, "translate(1010 244) rotate(6) scale(.62)")];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630"><defs>${DEFS}</defs><rect width="1200" height="630" fill="${C.bg}"/><g fill="${C.pink}" opacity=".07"><path transform="translate(560 30) rotate(12) scale(2.6)" d="M4 4H64V24L32 62H66V84H0V64L32 26H4Z"/><path transform="translate(20 430) rotate(-10) scale(2)" d="M4 4H64V24L32 62H66V84H0V64L32 26H4Z"/><path transform="translate(1090 250) rotate(14) scale(2.2)" d="M4 4H64V24L32 62H66V84H0V64L32 26H4Z"/></g>
${sticker([...title, ...side, place(k, `translate(64 ${ky}) rotate(-1.5)`), place(badge(s), "translate(990 52) rotate(6)"), place(heart(C.pink), `translate(566 ${ky + k.h - 44}) rotate(-10) scale(.62)`), place(heart(C.pink2), `translate(520 ${ky + k.h - 24}) rotate(8) scale(.44)`)], 46, [15, 16])}${over}
<rect x="58" y="30" width="${lw + 44}" height="44" rx="22" fill="${C.pink}"/><path d="${path(f.sans, lab, 80, 61, 25)}" fill="#2a0e18"/></svg>`;
  return png(svg);
}
const cache = new Map<string, Promise<Buffer>>();
/** Fixed pages are drawn once per server start. */
export function drawPage(key: string): Promise<Buffer> | null {
  if (key !== "home" && !Object.hasOwn(OG, key)) return null;
  if (!cache.has(key)) cache.set(key, key === "home" ? home() : draw({ label: labelFor(key), ...OG[key] }));
  return cache.get(key)!;
}
const home = async () => sharp({ create: { width: 1200, height: 630, channels: 3, background: C.bg } }).composite([{ input: await sharp(Buffer.from(banner())).resize(1000, 610, { fit: "inside" }).png().toBuffer(), gravity: "center" }]).png({ palette: true, quality: 92 }).toBuffer();
