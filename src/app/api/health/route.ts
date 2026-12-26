import { q } from "@/server/db";
import { paymentsReady } from "@/server/stripe";
export const dynamic = "force-dynamic";
export async function GET() { try { await q("SELECT 1"); return Response.json({ ok: true, payments: paymentsReady() }); } catch { return Response.json({ ok: false }, { status: 503 }); } }
