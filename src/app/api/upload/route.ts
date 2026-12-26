import { UserError } from "@/server/db";
import { saveUpload, type Scope } from "@/server/files";
import { api, sameOrigin } from "@/server/http";
import { actor } from "@/server/session";
export const POST = (req: Request) => api(async () => {
  sameOrigin(req); const u = await actor(); const f = await req.formData(); const file = f.get("file"); const scope = String(f.get("scope")) as Scope;
  if (!(file instanceof File) || !["public", "conversation", "dispute", "ticket"].includes(scope)) throw new UserError("Choose a file first.");
  const id = String(f.get("scope_id") ?? ""); if (scope !== "public" && !/^[0-9a-f-]{36}$/i.test(id)) throw new UserError("You cannot attach files here.");
  return Response.json({ id: await saveUpload(u, scope, id || null, Buffer.from(await file.arrayBuffer())) });
});
