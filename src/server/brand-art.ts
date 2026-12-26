import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse, type Font } from "opentype.js/dist/opentype.mjs";
import sharp from "sharp";
/** Lootera artwork, drawn as SVG: chunky lettering cut out like a sticker, a sleeping cat, and a plugin-style card. */
export const C = { char: "#282726", char2: "#3d3936", pink: "#eb7396", pink2: "#f4abc4", white: "#ffffff", bg: "#1b1a19", gold: "#f3b130", gold2: "#dca455" };
const load = (f: string): Font => { const b = readFileSync(join(process.cwd(), "assets", "fonts", f)); return parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer); };
let fonts: { fat: Font; sans: Font } | null = null;
export const font = () => (fonts ??= { fat: load("lilita-one-latin-400-normal.woff"), sans: load("schibsted-grotesk-latin-600-normal.woff") });
/** Keeps only what the font can draw, so other scripts and emoji never show as empty boxes. */
export const drawable = (f: Font, s: string) => [...s.normalize("NFC")].filter((c) => c === " " || f.charToGlyphIndex(c) > 0).join("").replace(/\s+/g, " ").trim();
export const width = (f: Font, s: string, size: number) => f.getAdvanceWidth(s, size);
export const path = (f: Font, s: string, x: number, y: number, size: number) => f.getPath(s, x, y, size).toPathData(1);
export function wrap(f: Font, s: string, size: number, max: number, lines: number) {
  const out: string[] = []; let cur = "", cut = false;
  for (let w of drawable(f, s).split(" ")) {
    if (cur && width(f, `${cur} ${w}`, size) <= max) { cur += ` ${w}`; continue; }
    if (cur) out.push(cur);
    if (out.length === lines) { cut = true; cur = ""; break; }
    while (width(f, w, size) > max) w = w.slice(0, -1);
    cur = w;
  }
  if (cur) out.push(cur);
  if (cut) { let l = out[lines - 1]; while (l && width(f, `${l}...`, size) > max) l = l.slice(0, -1).trimEnd(); out[lines - 1] = `${l}...`; }
  return out;
}
export const DEFS = `<pattern id="pc" width="330" height="300" patternUnits="userSpaceOnUse" patternTransform="rotate(24)"><rect width="330" height="300" fill="${C.char}"/><rect x="24" y="30" width="118" height="150" rx="20" fill="${C.char2}"/><rect x="196" y="160" width="104" height="120" rx="20" fill="${C.char2}"/></pattern>
<pattern id="pp" width="150" height="150" patternUnits="userSpaceOnUse" patternTransform="rotate(20)"><rect width="150" height="150" fill="${C.pink}"/><g fill="${C.pink2}" stroke="${C.pink2}" stroke-width="7" stroke-linejoin="round"><path d="M20 20H66V34L42 58H66V72H18V58L44 34H20Z"/><path d="M96 92H142V106L118 130H142V144H94V130L120 106H96Z"/></g></pattern>`;
/** A shape has an outline (`cut`, no colors) used for the sticker border, and the finished drawing. */
export type Shape = { cut: string; art: string };
export const place = (s: Shape, t: string): Shape => ({ cut: `<g transform="${t}">${s.cut}</g>`, art: `<g transform="${t}">${s.art}</g>` });
export const letters = (d: string, fill: "pc" | "pp" | string): Shape => ({ cut: `<path d="${d}"/>`, art: `<path d="${d}" fill="${fill.startsWith("#") ? fill : `url(#${fill})`}"/>` });
/** Letters set one by one with a little bounce, like cut paper. */
export function bouncy(s: string, x: number, y: number, size: number, fill: "pc" | "pp"): Shape & { w: number } {
  const f = font().fat, tilt = [-4, 3, -2, 4, -3, 2, -4], jump = [0, 10, -8, 6, -4, 8, -6]; let cut = "", art = "", at = x;
  [...s].forEach((c, i) => { const w = width(f, c, size), d = path(f, c, at, y + (jump[i % 7] * size) / 400, size), r = `rotate(${tilt[i % 7]} ${at + w / 2} ${y - size * 0.35})`; cut += `<path transform="${r}" d="${d}"/>`; art += `<path transform="${r}" d="${d}" fill="url(#${fill})"/>`; at += w * 1.03; });
  return { cut, art, w: at - x };
}
export function sticker(shapes: Shape[], border: number, drop: [number, number], id = "k", shadow = C.pink2) {
  return `<g id="${id}" stroke-linejoin="round" stroke-linecap="round"><g fill="${shadow}" stroke="${shadow}" stroke-width="${border}" transform="translate(${drop[0]} ${drop[1]})">${shapes.map((s) => s.cut).join("")}</g><g fill="#fff" stroke="#fff" stroke-width="${border}">${shapes.map((s) => s.cut).join("")}</g>${shapes.map((s) => s.art).join("")}</g>`;
}
const BODY = "M196 306C176 176 268 92 372 98C476 104 528 190 520 286Q518 310 492 310Z", TAIL = "M500 282C470 334 330 344 250 312";
const HEAD = "M52 44C58 28 72 30 80 42L122 100Q164 90 208 98L240 38C247 24 262 26 267 40C282 92 290 146 284 196C276 252 220 278 162 274C98 270 48 242 40 192C34 140 40 88 52 44Z";
/** 560 x 350, asleep. */
export const cat: Shape = {
  cut: `<path d="${BODY}"/><path d="${TAIL}" fill="none" style="stroke-width:96"/><path d="${HEAD}"/><ellipse cx="112" cy="286" rx="52" ry="30"/><ellipse cx="212" cy="292" rx="52" ry="30"/>`,
  art: `<g stroke="${C.pink2}" stroke-width="15" fill="${C.pink}"><path d="${BODY}"/><path d="M402 128C450 146 480 186 484 232" fill="none"/><path d="${TAIL}" fill="none" stroke-width="58"/><path d="${TAIL}" fill="none" stroke="${C.pink}" stroke-width="30"/><ellipse cx="112" cy="286" rx="46" ry="24"/><ellipse cx="212" cy="292" rx="46" ry="24"/><path d="${HEAD}"/></g><g fill="none" stroke="${C.pink2}" stroke-width="13"><path d="M76 184Q100 212 132 200"/><path d="M186 198Q218 206 240 176"/><path d="M148 222Q155 232 162 222Q169 232 176 222" stroke-width="9"/></g>`,
};
const Z = "M4 4H64V24L32 62H66V84H0V64L32 26H4Z";
export const zzz: Shape = (() => { const z = [["#ff8fb3", "translate(0 122) rotate(8) scale(1.05)"], [C.pink, "translate(78 58) rotate(5) scale(.86)"], ["#ff8fb3", "translate(138 0) rotate(8) scale(.66)"]]; const g = (c: string | null) => z.map(([f, t]) => `<path transform="${t}" d="${Z}"${c === null ? "" : ` fill="${f}" stroke="${f}" stroke-width="8"`}/>`).join(""); return { cut: g(null), art: g("") }; })();
/** 170 x 180 parcel. */
export const box: Shape = { cut: `<path d="M20 30L104 4L166 50L150 146L74 172L6 124Z"/>`, art: `<path d="M20 30L104 4L166 50L86 78Z" fill="${C.char2}"/><path d="M20 30L86 78L74 172L6 124Z" fill="${C.char}"/><path d="M86 78L166 50L150 146L74 172Z" fill="#544e4a"/><path d="M42 46L124 19L143 33L62 61Z" fill="${C.gold}"/><path d="M42 46L62 61L56 108L36 94Z" fill="${C.gold2}"/>` };
/** 210 x 140 controller. */
export const pad: Shape = (() => { const d = "M58 14H152C190 14 204 60 208 100C211 136 174 142 158 116L146 98H64L52 116C36 142 -1 136 2 100C6 60 20 14 58 14Z"; return { cut: `<path d="${d}"/>`, art: `<path d="${d}" fill="${C.char}"/><path d="M52 46H66V32H80V46H94V60H80V74H66V60H52Z" fill="#fff"/><circle cx="138" cy="62" r="9" fill="${C.pink}"/><circle cx="160" cy="44" r="9" fill="${C.pink2}"/>` }; })();
const HEART = "M50 92C20 68 2 48 4 26C6 6 34 -2 50 20C66 -2 94 6 96 26C98 48 80 68 50 92Z";
export const heart = (fill: string): Shape => ({ cut: `<path d="${HEART}"/>`, art: `<path d="${HEART}" fill="${fill}"/>` });
/** The "plugin card" with its switch on. */
export function card(title: string, body: string, w: number, size = 34, lines = 3): Shape & { h: number } {
  const f = font().sans, p = size * 1.25, text = wrap(f, body, size * 0.82, w - p * 2, lines), h = p * 2.5 + size * 0.9 + text.length * size * 1.16, sw = size * 2.5, sh = size * 1.45, sx = w - p - sw, sy = p * 0.95;
  const head = wrap(f, title, size, sx - p * 1.5, 1)[0] ?? "";
  return { h, cut: `<rect width="${w}" height="${h}" rx="${size * 1.1}"/>`, art: `<rect width="${w}" height="${h}" rx="${size * 1.1}" fill="${C.char}"/><path d="${path(f, head, p, p * 0.95 + size, size)}" fill="#fff"/><rect x="${sx}" y="${sy}" width="${sw}" height="${sh}" rx="${sh / 2}" fill="${C.pink}"/><circle cx="${sx + sw - sh / 2}" cy="${sy + sh / 2}" r="${sh * 0.39}" fill="#fff"/><path d="M${sx + sw - sh / 2 - sh * 0.17} ${sy + sh / 2 + sh * 0.01}l${sh * 0.12} ${sh * 0.12}l${sh * 0.22} -${sh * 0.23}" fill="none" stroke="${C.pink}" stroke-width="${sh * 0.09}"/>${text.map((l, i) => `<path d="${path(f, l, p, p * 1.7 + size * 2 + i * size * 1.16, size * 0.82)}" fill="#c9c4c0"/>`).join("")}` };
}
export function banner(bg = "") {
  const top = bouncy("Lootera", 250, 640, 400, "pc"), low = bouncy(".shop", 960, 960, 400, "pp"), k = card("payment hold", "Keeps your money safe until you say the order arrived", 560, 44);
  const s = sticker([top, low, place(cat, "translate(268 640) scale(1.16)"), place(zzz, "translate(846 642) rotate(4) scale(.94)"), place(pad, "translate(400 128) rotate(-9) scale(1.02)"), place(box, "translate(700 100) scale(1.08)"), place(k, "translate(1010 70) rotate(3)"), place(heart(C.pink), "translate(1476 288) rotate(-10) scale(1.05)"), place(heart(C.pink2), "translate(1588 322) rotate(8) scale(.78)")], 84, [36, 36]);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="120 0 1880 1160" width="1880" height="1160"><defs>${DEFS}</defs>${bg ? `<rect x="120" width="1880" height="1160" fill="${bg}"/>` : ""}${s}</svg>`;
}
const icon = (): Shape[] => { const f = font().fat, w = path(f, "L", 40, 372, 500); return [letters(w, "pc"), place({ cut: `<path d="${HEAD}"/>`, art: `<g stroke="${C.pink2}" stroke-width="16"><path d="${HEAD}" fill="${C.pink}"/></g><g fill="none" stroke="${C.pink2}" stroke-width="17"><path d="M76 180Q100 212 134 196"/><path d="M186 194Q218 206 242 172"/></g>` }, "translate(186 178) scale(.98)")]; };
/** The square mark: a paper-cut L with the cat leaning on it. */
export const mark = (size = 512) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="${size}" height="${size}"><defs>${DEFS}</defs>${sticker(icon(), 44, [0, 0])}</svg>`;
export const png = (svg: string, w?: number) => sharp(Buffer.from(svg)).resize(w).png({ compressionLevel: 9, palette: true, quality: 92 }).toBuffer();
