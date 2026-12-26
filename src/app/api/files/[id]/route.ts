import { one } from "@/server/db";
import { canAccess, type Scope } from "@/server/files";
import { api } from "@/server/http";
import { currentUser } from "@/server/session";
export const GET = (_: Request, { params }: { params: Promise<{ id: string }> }) => api(async () => {
  const { id } = await params; const none = () => new Response("Not found", { status: 404 });
  if (!/^[0-9a-f-]{36}$/i.test(id)) return none();
  const f = await one<{ scope: Scope; scope_id: string | null; mime: string; bytes: Buffer }>(`SELECT scope, scope_id, mime, bytes FROM files WHERE id=$1`, [id]);
  if (!f || (f.scope !== "public" && !(await canAccess(await currentUser(), f.scope, f.scope_id)))) return none();
  return new Response(new Uint8Array(f.bytes), { headers: { "Content-Type": f.mime === "text/plain" ? "text/plain; charset=utf-8" : f.mime, "Content-Disposition": f.mime === "text/plain" ? 'attachment; filename="attachment.txt"' : "inline", "Cache-Control": f.scope === "public" ? "public, max-age=31536000, immutable" : "private, no-store", "Content-Security-Policy": "default-src 'none'; sandbox", "X-Content-Type-Options": "nosniff" } });
});
