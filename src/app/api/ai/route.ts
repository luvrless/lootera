import { aiMessages, aiReady, answer, beginTurn, convFor } from "@/server/ai";
import { UserError } from "@/server/db";
import { api, sameOrigin } from "@/server/http";
import { actor } from "@/server/session";
export const maxDuration = 120;
const UID = /^[0-9a-f-]{36}$/i;
export const GET = (req: Request) => api(async () => { const u = await actor(), p = new URL(req.url).searchParams, id = p.get("id") ?? ""; const c = UID.test(id) ? await convFor(u.id, id) : null; if (!c) throw new UserError("Conversation not found."); return Response.json({ mode: c.mode, messages: await aiMessages(id, Number(p.get("after")) || 0) }, { headers: { "Cache-Control": "no-store" } }); });
export const POST = (req: Request) => api(async () => {
  sameOrigin(req); if (!aiReady()) throw new UserError("The assistant is not switched on yet. Support can help you instead.");
  const u = await actor(), b = (await req.json()) as { id?: string; text?: string; scope?: string }; if (b.id && !UID.test(b.id)) throw new UserError("Conversation not found.");
  const c = await beginTurn(u, b.id ?? null, String(b.text ?? "").trim(), b.scope === "founder" ? "founder" : "member"); const headers = { "X-Conversation": c.id, "X-Mode": c.mode, "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" };
  if (c.mode !== "ai") return new Response(null, { status: 200, headers });
  const enc = new TextEncoder(), it = answer(u, c, req.signal);
  return new Response(new ReadableStream({ async pull(k) { const n = await it.next(); if (n.done) k.close(); else k.enqueue(enc.encode(n.value)); }, async cancel() { await it.return(undefined); } }), { headers });
});
