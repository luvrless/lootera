import { NextResponse, type NextRequest } from "next/server";
import { soonHides } from "@/lib/soon";
import { sessionRole } from "@/server/session";
import { settings } from "@/server/settings";
import { ROOT_HOST, route, SITE_URL, SUBDOMAINS } from "@/lib/sites";
const FORMS = SUBDOMAINS ? ` ${SITE_URL} ${SITE_URL.split("//")[0]}//*.${ROOT_HOST}` : "";
/** Sends official pages to their subdomain, and adds a per-request nonce so no inline script can run unless we rendered it. */
async function hidden(req: NextRequest, path: string) {
  try {
    if (!soonHides(true, null, path) || !(await settings()).coming_soon) return false;
    return soonHides(true, await sessionRole((n) => req.cookies.get(n)?.value), path);
  } catch (e) { console.error("[gate]", (e as Error).message); return true; }
}
export async function proxy(req: NextRequest) {
  if (req.nextUrl.pathname.startsWith("/api/")) return (await hidden(req, req.nextUrl.pathname)) ? NextResponse.json({ error: "Lootera is not open yet." }, { status: 403 }) : NextResponse.next();
  const to = route((req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "").toLowerCase(), req.nextUrl.pathname, req.nextUrl.search);
  if (to.kind === "redirect" && (req.method === "GET" || req.method === "HEAD")) return NextResponse.redirect(to.url, 307);
  const page = to.kind === "rewrite" ? to.path : req.nextUrl.pathname, soon = await hidden(req, page);
  const nonce = btoa(crypto.randomUUID());
  const dev = process.env.NODE_ENV !== "production";
  const csp = [
    "default-src 'self'", `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`, "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:", "font-src 'self'", `connect-src 'self'${dev ? " ws:" : ""}`, `form-action 'self'${FORMS} https://checkout.stripe.com https://connect.stripe.com`,
    "frame-ancestors 'none'", "base-uri 'self'", "object-src 'none'", ...(dev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
  const headers = new Headers(req.headers);
  headers.set("x-nonce", nonce); headers.set("content-security-policy", csp);
  const init = { request: { headers } };
  const res = soon ? NextResponse.rewrite(new URL("/soon", req.url), init) : to.kind === "rewrite" ? NextResponse.rewrite(new URL(to.path + req.nextUrl.search, req.url), init) : NextResponse.next(init);
  res.headers.set("content-security-policy", csp);
  return res;
}
export const config = { matcher: ["/((?!_next/static|_next/image|brand/|favicon.ico|icon.svg|apple-icon).*)"] };
