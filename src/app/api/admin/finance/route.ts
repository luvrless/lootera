import { csvCell, financeRows } from "@/server/admin";
import { audit } from "@/server/guard";
import { api } from "@/server/http";
import { staffActor } from "@/server/session";
export const GET = (req: Request) => api(async () => { const u = await staffActor("finance.view"); const days = Math.min(3650, Math.max(1, Number(new URL(req.url).searchParams.get("days")) || 30)); const rows = await financeRows(days) as Record<string, unknown>[]; await audit(u, "finance.exported", null, { days, rows: rows.length }); const cols = ["order_number", "paid_at", "status", "currency", "listing", "service_fee", "total", "refunded", "seller_earnings", "payout", "seller", "payment", "transfer"]; return new Response("\uFEFF" + [cols.join(","), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(","))].join("\r\n"), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="lootera-finance-${days}d.csv"`, "Cache-Control": "no-store" } }); });
