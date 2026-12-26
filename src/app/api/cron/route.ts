import { safeEqual } from "@/server/crypto";
import { runJobs } from "@/server/orders";
export const maxDuration = 60;
export async function GET(req: Request) { const s = process.env.CRON_SECRET; if (!s || !safeEqual(req.headers.get("authorization") ?? "", `Bearer ${s}`)) return new Response("Unauthorized", { status: 401 }); return Response.json(await runJobs()); }
