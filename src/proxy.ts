import { NextResponse, type NextRequest } from "next/server";
import { ROOT_HOST, route, SITE_URL, SUBDOMAINS } from "@/lib/sites";
const FORMS = SUBDOMAINS ? ` ${SITE_URL} ${SITE_URL.split("//")[0]}//*.${ROOT_HOST}` : "";
/** Sends official pages to their subdomain, and adds a per-request nonce so no inline script can run unless we rendered it. */
export function proxy(req: NextRequest) {
  const to = route((req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "").toLowerCase(), req.nextUrl.pathname, req.nextUrl.search);
  if (to.kind === "redirect" && (req.method === "GET" || req.method === "HEAD")) return NextResponse.redirect(to.url, 307);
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
  const res = to.kind === "rewrite" ? NextResponse.rewrite(new URL(to.path + req.nextUrl.search, req.url), init) : NextResponse.next(init);
  res.headers.set("content-security-policy", csp);
  return res;
}
export const config = { matcher: ["/((?!api/|_next/static|_next/image|brand/|favicon.ico|icon.svg|apple-icon).*)"] };
