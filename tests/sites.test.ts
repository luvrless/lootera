import { afterEach, beforeEach, expect, it, vi } from "vitest";
const load = async (url: string) => { vi.resetModules(); vi.stubEnv("PUBLIC_SITE_URL", url); return import("../src/lib/sites"); };
const at = (t: string) => vi.useFakeTimers({ now: new Date(t), toFake: ["Date"] });
beforeEach(() => { at("2027-01-05T00:00:00Z"); }); afterEach(() => { vi.useRealTimers(); });
it("keeps links on the main domain until every network knows the subdomains", async () => {
  at("2026-12-27T00:00:00Z"); const { href, route, SITES } = await load("https://lootera.shop"), M = "lootera.shop";
  expect(href("/docs/fees?a=1")).toBe("https://lootera.shop/docs/fees?a=1"); expect(href("/legal/terms")).toBe("https://lootera.shop/legal/terms"); expect(href("/how-it-works")).toBe("https://lootera.shop/docs/how-it-works");
  for (const s of Object.values(SITES)) expect(route(M, s.base)).toEqual({ kind: "pass" });
  expect(route(M, "/how-it-works")).toEqual({ kind: "redirect", url: "https://lootera.shop/docs/how-it-works" }); expect(route(`terms.${M}`, "/")).toEqual({ kind: "rewrite", path: "/legal/terms" });
  at("2026-12-28T21:00:01Z"); expect(href("/sell")).toBe("https://sell.lootera.shop/"); expect(route(M, "/sell")).toEqual({ kind: "redirect", url: "https://sell.lootera.shop/" });
});
it("gives official pages their own subdomain and keeps the shop on the main one", async () => {
  const { href, absolute } = await load("https://lootera.shop");
  expect(href("/docs")).toBe("https://docs.lootera.shop/"); expect(href("/docs/fees")).toBe("https://docs.lootera.shop/fees"); expect(href("/how-it-works")).toBe("https://docs.lootera.shop/how-it-works");
  expect(href("/support?order=5")).toBe("https://support.lootera.shop/?order=5"); expect(href("/support/abc#x")).toBe("https://support.lootera.shop/abc#x");
  expect(href("/legal/terms")).toBe("https://terms.lootera.shop/"); expect(href("/legal/privacy")).toBe("https://privacy.lootera.shop/"); expect(href("/sell")).toBe("https://sell.lootera.shop/");
  for (const p of ["/", "/c/roblox", "/listing/1", "/browse?q=a", "/sell/dashboard", "/account", "/legal/nope"]) expect(href(p)).toBe(`https://lootera.shop${p}`);
  for (const p of ["//evil.com", "https://x.y/z", "?page=2", "#top", "/api/files/1"]) expect(href(p)).toBe(p);
  expect(absolute("/api/og/terms.png")).toBe("https://lootera.shop/api/og/terms.png");
});
it("routes each host to the right page", async () => {
  const { route } = await load("https://lootera.shop"), M = "lootera.shop";
  expect(route(M, "/legal/terms")).toEqual({ kind: "redirect", url: "https://terms.lootera.shop/" }); expect(route(M, "/how-it-works").kind).toBe("redirect"); expect(route(M, "/c/roblox")).toEqual({ kind: "pass" });
  expect(route(`terms.${M}`, "/")).toEqual({ kind: "rewrite", path: "/legal/terms" }); expect(route(`docs.${M}`, "/fees")).toEqual({ kind: "rewrite", path: "/docs/fees" }); expect(route(`docs.${M}`, "/how-it-works")).toEqual({ kind: "rewrite", path: "/docs/how-it-works" }); expect(route(`docs.${M}`, "/docs/fees")).toEqual({ kind: "redirect", url: "https://docs.lootera.shop/fees" });
  expect(route(`support.${M}`, "/login", "?next=/support")).toEqual({ kind: "redirect", url: "https://lootera.shop/login?next=/support" }); expect(route(`terms.${M}`, "/c/roblox")).toEqual({ kind: "redirect", url: "https://lootera.shop/c/roblox" });
  expect(route(`www.${M}`, "/browse", "?q=a")).toEqual({ kind: "redirect", url: "https://lootera.shop/browse?q=a" }); expect(route(`nope.${M}`, "/x")).toEqual({ kind: "redirect", url: "https://lootera.shop" });
  expect(route(`constructor.${M}`, "/").kind).toBe("redirect"); expect(route("evil-lootera.shop", "/legal/terms")).toEqual({ kind: "pass" });
});
it("turns subdomains off on bare localhost", async () => { const { href, route } = await load("http://localhost:3000"); expect(href("/docs")).toBe("/docs"); expect(route("localhost:3000", "/legal/terms")).toEqual({ kind: "pass" }); });
it("draws a different link image for every official page", async () => {
  await load("https://lootera.shop"); const { drawPage } = await import("../src/server/og"), { OG } = await import("../src/lib/og-pages"), sharp = (await import("sharp")).default;
  const seen = new Set<string>();
  for (const k of ["home", ...Object.keys(OG)]) { const b = await drawPage(k)!, m = await sharp(b).metadata(); expect([m.width, m.height]).toEqual([1200, 630]); seen.add(b.toString("base64")); }
  expect(seen.size).toBe(Object.keys(OG).length + 1); expect(drawPage("constructor")).toBeNull();
}, 60_000);
it("lists every subdomain in the Cloudflare config", async () => {
  const { SITES } = await load("https://lootera.shop"), text = (await import("node:fs")).readFileSync("wrangler.jsonc", "utf8");
  for (const s of Object.keys(SITES)) expect(text).toContain(`"${s}.lootera.shop"`);
});
