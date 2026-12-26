import Link from "@/components/link";
import { Table } from "@/components/admin";
import { Tabs } from "@/components/order-list";
import { Empty, PageHead, Status } from "@/components/ui";
import { ago } from "@/lib/format";
import { q } from "@/server/db";
import { requireStaff } from "@/server/session";
export const metadata = { title: "Applications" };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) { await requireStaff("sellers.review"); const s = (await searchParams).status === "done" ? "done" : ""; const rows = await q<{ id: string; username: string; country: string; guardian_required: boolean; status: string; created_at: Date; products: string }>(`SELECT a.id,u.username,a.country,a.guardian_required,a.status,a.created_at,a.products FROM seller_applications a JOIN users u ON u.id=a.user_id WHERE (a.status IN ('approved','rejected'))=$1 ORDER BY a.created_at ${s ? "DESC" : ""} LIMIT 200`, [!!s]); return <><PageHead title="Seller applications" /><Tabs base="/admin/applications" value={s} items={[["", "Waiting"], ["done", "Decided"]]} /><div className="card overflow-hidden">{rows.length ? <Table head={["Applicant", "Wants to sell", "Country", "Status", "Sent"]}>{rows.map((r) => <tr key={r.id}><td><Link className="font-medium hover:underline" href={`/admin/applications/${r.id}`}>{r.username}</Link>{r.guardian_required && <span className="ml-2 text-warn">Under 18</span>}</td><td className="max-w-md truncate text-soft">{r.products}</td><td>{r.country}</td><td><Status s={r.status} /></td><td className="whitespace-nowrap">{ago(r.created_at)}</td></tr>)}</Table> : <Empty title={s ? "No decisions yet" : "No applications waiting"} />}</div></>; }
