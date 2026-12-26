import { UserError } from "./db";
/** Route handlers do not get the origin check Server Actions have, so state-changing ones call this. */
export function sameOrigin(req: Request) {
  const o = req.headers.get("origin"), host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!o || new URL(o).host !== host) throw new UserError("Request blocked.");
}
export async function api(fn: () => Promise<Response>): Promise<Response> {
  try { return await fn(); } catch (e) {
    if (e instanceof UserError) return Response.json({ error: e.message }, { status: 400 });
    console.error("[api]", e); return Response.json({ error: "Something went wrong on our side." }, { status: 500 });
  }
}
