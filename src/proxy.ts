import { NextResponse, type NextRequest } from "next/server";
/** Per-request nonce so no inline script can run unless we rendered it. */
export function proxy(req: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const dev = process.env.NODE_ENV !== "production";
  const csp = [
    "default-src 'self'", `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`, "style-src 'self' 'unsafe-inline'",
    "img-src 'self' blob: data:", "font-src 'self'", `connect-src 'self'${dev ? " ws:" : ""}`, "form-action 'self' https://checkout.stripe.com https://connect.stripe.com",
    "frame-ancestors 'none'", "base-uri 'self'", "object-src 'none'", ...(dev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
  const headers = new Headers(req.headers);
  headers.set("x-nonce", nonce); headers.set("content-security-policy", csp);
  const res = NextResponse.next({ request: { headers } });
  res.headers.set("content-security-policy", csp);
  return res;
}
export const config = { matcher: [{ source: "/((?!api|_next/static|_next/image|favicon.ico|icon.svg).*)", missing: [{ type: "header", key: "next-router-prefetch" }] }] };
