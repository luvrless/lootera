import { q } from "@/server/db";
import { payMode } from "@/server/paymode";
import { paymentsReady } from "@/server/stripe";
export const dynamic = "force-dynamic";
export async function GET() { try { await q("SELECT 1"); return Response.json({ ok: true, payments: paymentsReady(), mode: await payMode() }); } catch { return Response.json({ ok: false }, { status: 503 }); } }
