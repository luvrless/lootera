import { suggest } from "@/server/catalog";
import { limit } from "@/server/guard";
import { api } from "@/server/http";
import { clientInfo } from "@/server/session";
export const GET = (req: Request) => api(async () => { await limit(`suggest:${(await clientInfo()).ip}`, 240, 60); return Response.json({ items: await suggest((new URL(req.url).searchParams.get("q") ?? "").slice(0, 80)) }); });
