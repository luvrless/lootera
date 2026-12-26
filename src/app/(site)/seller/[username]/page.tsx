import { meta } from "@/lib/meta";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Report } from "@/components/report";
import { ReviewList } from "@/components/reviews";
import { Avatar, Empty, Grid, Pager, Pill, SELLER_BADGES, Stat } from "@/components/ui";
import { search, sellerStats } from "@/server/catalog";
import { one } from "@/server/db";
import { currentUser } from "@/server/session";
import { day, minutesLabel, num } from "@/lib/format";
type P = { params: Promise<{ username: string }>; searchParams: Promise<Record<string, string>> };
const get = (n: string) => one<{ id: string; username: string; bio: string; avatar_file: string | null; banner_file: string | null; created_at: Date; tagline: string; badges: string[] }>(`SELECT u.id,u.username,u.bio,u.avatar_file,u.banner_file,u.created_at,sp.tagline,sp.badges FROM users u JOIN seller_profiles sp ON sp.user_id=u.id WHERE u.username=$1 AND u.status='active' AND sp.status='approved'`, [n]);
export async function generateMetadata({ params }: P): Promise<Metadata> { const s = await get((await params).username); return s ? meta(`seller/${encodeURIComponent(s.username)}`, `/seller/${encodeURIComponent(s.username)}`, `${s.username}'s store`, s.tagline || "Browse everything in this store") : {}; }
export default async function Page({ params, searchParams }: P) {
  const s = await get((await params).username); if (!s) notFound(); const [st, r, u] = await Promise.all([sellerStats(s.id), search({ seller: s.id, page: Number((await searchParams).page) || 1, size: 12 }), currentUser()]);
  let h = 0; for (const c of s.username) h = (h * 31 + c.charCodeAt(0)) % 360;
  return <><div className="tile h-36 sm:h-52" style={{ "--h": h } as React.CSSProperties}>{s.banner_file && <img src={`/api/files/${s.banner_file}`} alt="" className="size-full object-cover" />}</div><div className="wrap">
    <div className="-mt-12 flex flex-wrap items-end gap-4"><Avatar name={s.username} file={s.avatar_file} className="size-24 border-4 border-bg text-3xl" /><div className="min-w-0 flex-1 pb-1"><h1 className="text-2xl font-bold sm:text-3xl">{s.username}</h1><div className="mt-1.5 flex flex-wrap gap-1.5">{s.badges.map((b) => <Pill key={b} tone="info">{SELLER_BADGES[b] ?? b}</Pill>)}{st.completed < 5 && <Pill>New seller</Pill>}</div></div>{u && u.id !== s.id && <Report type="user" target={s.id} label="Report seller" />}</div>
    {(s.tagline || s.bio) && <div className="mt-5 max-w-[70ch]">{s.tagline && <p className="text-lg">{s.tagline}</p>}{s.bio && <p className="mt-2 whitespace-pre-wrap text-soft">{s.bio}</p>}</div>}
    <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-5"><Stat label="Rating" value={st.rating ? st.rating.toFixed(1) : "None yet"} sub={`${num(st.reviews)} reviews`} /><Stat label="Completed orders" value={num(st.completed)} /><Stat label="Typical delivery" value={st.avg_delivery === null ? "No data" : minutesLabel(Math.max(1, Math.round(st.avg_delivery)))} /><Stat label="Answers buyers" value={st.response_rate === null ? "No data" : `${Math.round(st.response_rate)}%`} /><Stat label="Member since" value={day(s.created_at).split(" ").slice(1).join(" ")} /></div>
    <section className="mt-10"><h2 className="mb-4 text-xl font-semibold">Products</h2>{r.items.length ? <><Grid items={r.items} /><Pager page={r.page} pages={r.pages} href={(p) => `/seller/${s.username}?page=${p}`} /></> : <div className="card"><Empty title="Nothing for sale right now" /></div>}</section><section className="mt-12"><h2 className="mb-4 text-xl font-semibold">Reviews</h2><ReviewList sellerId={s.id} stats={st} take={30} /></section></div></>;
}
