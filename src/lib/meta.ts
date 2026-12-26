import type { Metadata } from "next";
import { OG } from "./og-pages";
import { absolute } from "./sites";
/** Title, canonical address and the page's own link image. `og` is the image name under /api/og. */
export function meta(og: string, path: string, title?: string, description?: string): Metadata {
  const p = OG[og], t = title ?? p?.title, d = description ?? p?.line, image = absolute(`/api/og/${og}.png`), full = `${t} | Lootera`;
  return { title: t, description: d, alternates: { canonical: absolute(path) }, openGraph: { siteName: "Lootera", type: "website", title: full, description: d, url: absolute(path), images: [{ url: image, width: 1200, height: 630, alt: full }] }, twitter: { card: "summary_large_image", title: full, description: d, images: [image] } };
}
