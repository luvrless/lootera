import Link from "next/link";
import { Find, Table } from "@/components/admin";
import { Avatar, Empty, PageHead, Pager, Pill, Status } from "@/components/ui";
import { day } from "@/lib/format";
import { one, q } from "@/server/db";
import { requireStaff } from "@/server/session";
export const metadata = { title: "Members" };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const u = await requireStaff("users.view"), v = await searchParams, f = v.q?.trim().slice(0, 80) ?? "", page = Math.max(1, Math.min(9999, Number(v.page) || 1)); const w = `u.status<>'deleted' AND ($1='' OR u.username ILIKE '%'||$1||'%' OR u.email = $1) AND ($2 OR u.role<>'founder')`, p = [f.replace(/[%_\\]/g, "\\$&"), u.role === "founder"]; const n = (await one<{ n: number }>(`SELECT count(*) n FROM users u WHERE ${w}`, p))!.n;
  const rows = await q<{ id: string; username: string; avatar_file: string | null; status: string; role: string; staff: string | null; seller: string | null; created_at: Date; orders: number }>(`SELECT u.id,u.username,u.avatar_file,u.status,u.role,r.name staff,sp.status seller,u.created_at,(SELECT count(*) FROM orders o WHERE o.buyer_id=u.id AND paid_at IS NOT NULL) orders FROM users u LEFT JOIN staff_roles r ON r.id=u.staff_role_id LEFT JOIN seller_profiles sp ON sp.user_id=u.id WHERE ${w} ORDER BY u.created_at DESC LIMIT 40 OFFSET ${(page - 1) * 40}`, p);
  return <><PageHead title="Members" sub={`${n} accounts`}><Find value={f} placeholder="Username or exact email" /></PageHead><div className="card overflow-hidden">{rows.length ? <Table head={["Member", "Type", "Status", "Purchases", "Joined"]} right={[3]}>{rows.map((r) => <tr key={r.id}><td><Link href={`/admin/users/${r.id}`} className="flex items-center gap-3 font-medium hover:underline"><Avatar name={r.username} file={r.avatar_file} className="size-8 text-xs" />{r.username}</Link></td><td>{r.role === "founder" ? <Pill tone="info">Founder</Pill> : r.staff ? <Pill tone="info">{r.staff}</Pill> : r.seller === "approved" ? "Seller" : "Buyer"}</td><td><Status s={r.status} /></td><td className="text-right">{r.orders}</td><td className="whitespace-nowrap">{day(r.created_at)}</td></tr>)}</Table> : <Empty title="No member matches" />}</div><Pager page={page} pages={Math.ceil(n / 40)} href={(x) => `?${new URLSearchParams({ q: f, page: String(x) })}`} /></>;
}
