import { exportData } from "@/server/accounts";
import { limit } from "@/server/guard";
import { api } from "@/server/http";
import { actor } from "@/server/session";
export const GET = () => api(async () => { const u = await actor(); await limit(`export:${u.id}`, 10, 3600); return new Response(JSON.stringify(await exportData(u.id), null, 2), { headers: { "Content-Type": "application/json", "Content-Disposition": `attachment; filename="lootera-data-${u.username}.json"`, "Cache-Control": "private, no-store" } }); });
