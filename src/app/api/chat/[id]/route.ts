import { loadMessages, sendMessage, setTyping } from "@/server/chat";
import { UserError } from "@/server/db";
import { api, sameOrigin } from "@/server/http";
import { actor } from "@/server/session";
type C = { params: Promise<{ id: string }> };
const id = async (c: C) => { const { id } = await c.params; if (!/^[0-9a-f-]{36}$/i.test(id)) throw new UserError("Conversation not found."); return id; };
export const GET = (req: Request, c: C) => api(async () => Response.json(await loadMessages((await actor()).id, await id(c), Number(new URL(req.url).searchParams.get("after")) || 0), { headers: { "Cache-Control": "no-store" } }));
export const POST = (req: Request, c: C) => api(async () => {
  sameOrigin(req); const u = await actor(), cid = await id(c), b = (await req.json()) as { typing?: boolean; body?: string; file?: string };
  if (b.typing) { await setTyping(u.id, cid); return Response.json({}); }
  if (b.file && !/^[0-9a-f-]{36}$/i.test(b.file)) throw new UserError("That attachment is not available.");
  await sendMessage(u, cid, String(b.body ?? ""), b.file || null); return Response.json({ ok: true });
});
