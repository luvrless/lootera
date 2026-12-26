/** Official Lootera pages each live on their own subdomain. The shop itself (categories, products, stores, account) stays on the main domain. */
export const SITE_URL = (process.env.PUBLIC_SITE_URL || process.env.SITE_URL || "https://lootera.shop").replace(/\/+$/, "");
const root = new URL(SITE_URL);
/** Off for bare localhost and IP addresses, which cannot have subdomains. */
export const SUBDOMAINS = root.hostname.includes(".") && !/^[\d.]+$/.test(root.hostname);
/** The domain changed nameservers on 26 December 2026, and some networks remember the old ones, which do not know the subdomains. Until this moment
 *  links stay on the main domain, where every page also works. The subdomains themselves already answer. Delete this once it has passed. */
export const SUBDOMAINS_SINCE = Date.parse("2026-12-28T21:00:00Z");
const linked = () => SUBDOMAINS && (root.hostname !== "lootera.shop" || Date.now() >= SUBDOMAINS_SINCE);
export const ROOT_HOST = root.host;
export const COOKIE_DOMAIN = root.hostname;
export const LEGAL_SITES = ["terms", "privacy", "cookies", "refunds", "disputes", "buyer-protection", "seller-agreement", "seller-rules", "prohibited-products", "about"];
/** subdomain -> folder in the app. `deep` sites also own everything below that folder. */
export const SITES: Record<string, { base: string; deep?: boolean }> = {
  docs: { base: "/docs", deep: true }, support: { base: "/support", deep: true }, assistant: { base: "/assistant" }, sell: { base: "/sell" }, donate: { base: "/donate" },
  ...Object.fromEntries(LEGAL_SITES.map((s) => [s, { base: `/legal/${s}` }])),
};
const split = (p: string): [string, string] => { const i = p.search(/[?#]/); return i < 0 ? [p, ""] : [p.slice(0, i), p.slice(i)]; };
const origin = (sub?: string) => `${root.protocol}//${sub ? `${sub}.` : ""}${root.host}`;
const ALIAS = "/how-it-works";
/** Which subdomain owns this app path, and the path on it. */
export function ownerOf(pathname: string): { sub: string; path: string } | null {
  const p = pathname === ALIAS ? "/docs/how-it-works" : pathname.replace(/(.)\/$/, "$1");
  for (const [sub, s] of Object.entries(SITES)) { if (p === s.base) return { sub, path: "/" }; if (s.deep && p.startsWith(`${s.base}/`)) return { sub, path: p.slice(s.base.length) }; }
  return null;
}
/** Full address of an app path. Anything that is not a plain path is returned unchanged. */
export function href(to: string): string {
  if (!SUBDOMAINS || !to.startsWith("/") || to.startsWith("//") || to.startsWith("/api/")) return to;
  const [p, rest] = split(to), o = ownerOf(p);
  if (o && !linked()) return `${origin()}${p === ALIAS ? "/docs/how-it-works" : p}${rest}`;
  return o ? `${origin(o.sub)}${o.path}${rest}` : `${origin()}${p}${rest}`;
}
/** Same, but always absolute. For emails and link previews. */
export const absolute = (to: string) => { const h = href(to); return h.startsWith("/") ? SITE_URL + h : h; };
export type Route = { kind: "pass" } | { kind: "rewrite"; path: string } | { kind: "redirect"; url: string };
/** What the server does with a request for `pathname` on `host`. */
export function route(host: string, pathname: string, search = ""): Route {
  if (!SUBDOMAINS) return { kind: "pass" };
  if (host === ROOT_HOST) return ownerOf(pathname) && (linked() || pathname === ALIAS) ? { kind: "redirect", url: href(pathname + search) } : { kind: "pass" };
  if (COOKIE_DOMAIN.endsWith(".localhost") && /^(localhost|127\.0\.0\.1):/.test(host)) return { kind: "redirect", url: href(pathname + search) };
  if (host === `www.${ROOT_HOST}`) return { kind: "redirect", url: href(pathname + search) };
  if (!host.endsWith(`.${ROOT_HOST}`)) return { kind: "pass" };
  const sub = host.slice(0, -ROOT_HOST.length - 1), s = Object.hasOwn(SITES, sub) ? SITES[sub] : null;
  if (!s) return { kind: "redirect", url: origin() };
  if (pathname === "/") return { kind: "rewrite", path: s.base };
  const own = pathname === ALIAS ? null : ownerOf(pathname);
  if (own) return { kind: "redirect", url: href(pathname + search) };
  // One segment under a deep site is its own page (docs/fees, support/<token>), unless the shop has a page there.
  if (s.deep && /^\/[^/]+$/.test(pathname) && !SHOP.has(pathname)) return { kind: "rewrite", path: s.base + pathname };
  return { kind: "redirect", url: origin() + pathname + search };
}
const SHOP = new Set(["/browse", "/cart", "/login", "/signup", "/forgot", "/reset", "/verify-email", "/account", "/admin"]);
/** Address printed on a page's share image. */
export const labelFor = (key: string) => { const sub = key === "how-it-works" ? "docs" : key; return Object.hasOwn(SITES, sub) ? `${sub}.lootera.shop${key === "how-it-works" ? "/how-it-works" : ""}` : `lootera.shop/${key}`; };
