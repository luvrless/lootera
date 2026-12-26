// Redraws the logo files in public/brand and the app icons. Run after changing src/server/brand-art.ts: npx tsx scripts/brand.ts
import { mkdirSync, writeFileSync } from "node:fs";
import sharp from "sharp";
import { banner, C, cat, DEFS, mark, place, png, sticker, zzz } from "../src/server/brand-art";
mkdirSync("public/brand", { recursive: true });
const raster = (svg: string, w: number) => sharp(Buffer.from(svg)).resize(w).png().toBuffer();
// The banner is for link previews only. The site itself uses mark.svg.
writeFileSync("public/brand/banner.png", await png(banner(), 1600));
writeFileSync("public/brand/cat.svg", `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -86 640 480" width="640" height="480"><defs>${DEFS}</defs>${sticker([cat, place(zzz, "translate(420 -56) rotate(6) scale(.78)")], 52, [18, 18])}</svg>`);
writeFileSync("public/brand/mark.svg", mark()); writeFileSync("public/brand/mark.png", await raster(mark(), 128)); writeFileSync("src/app/icon.svg", mark());
writeFileSync("src/app/apple-icon.png", await sharp({ create: { width: 180, height: 180, channels: 3, background: C.bg } }).composite([{ input: await raster(mark(), 150) }]).png().toBuffer());
