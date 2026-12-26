import { Bell, LayoutGrid, MessageSquare, Package, Settings, ShieldCheck } from "lucide-react";
import { SideNav } from "@/components/menu";
import { one } from "@/server/db";
import { requireUser } from "@/server/session";
export default async function Layout({ children }: { children: React.ReactNode }) {
  const u = await requireUser(); const c = await one<{ n: number; m: number }>(`SELECT count(*) n, count(*) FILTER (WHERE kind='messages') m FROM notifications WHERE user_id=$1 AND read_at IS NULL`, [u.id]);
  return <div className="wrap grid gap-6 py-8 lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-10"><SideNav title="Account" items={[{ href: "/account", label: "Overview", icon: <LayoutGrid />, exact: true }, { href: "/account/orders", label: "Orders", icon: <Package /> }, { href: "/account/messages", label: "Messages", icon: <MessageSquare />, badge: c!.m }, { href: "/account/notifications", label: "Notifications", icon: <Bell />, badge: c!.n }, { href: "/account/security", label: "Security", icon: <ShieldCheck /> }, { href: "/account/settings", label: "Settings", icon: <Settings /> }]} /><div className="min-w-0">{children}</div></div>;
}
