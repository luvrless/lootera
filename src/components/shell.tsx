import Link from "next/link";
import { Bell, Menu as Burger, ShoppingCart } from "lucide-react";
import { logout } from "@/app/actions/auth";
import { isStaff } from "@/lib/permissions";
import { one } from "@/server/db";
import { currentUser, type User } from "@/server/session";
import { settings } from "@/server/settings";
import { Logo } from "./glyph";
import { Menu, MenuLink } from "./menu";
import { SearchBox } from "./search-box";
import { Avatar } from "./ui";
const NAV: [string, string][] = [["/browse", "Browse"], ["/how-it-works", "How it works"], ["/sell", "Sell"], ["/support", "Support"]];
const Count = ({ n }: { n: number }) => (n ? <span className="num absolute -top-0.5 -right-0.5 min-w-[18px] rounded-full bg-accent px-1 text-center text-[11px] leading-[18px] font-bold text-accent-ink">{n > 99 ? "99+" : n}</span> : null);
export async function Header({ search = true }: { search?: boolean }) {
  const u = await currentUser();
  const c = u ? await one<{ cart: number; unread: number }>(`SELECT (SELECT count(*) FROM cart_items WHERE user_id=$1) cart, (SELECT count(*) FROM notifications WHERE user_id=$1 AND read_at IS NULL) unread`, [u.id]) : null;
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg">
      <div className="wrap flex h-16 items-center gap-3 lg:gap-6">
        <Link href="/" aria-label="Lootera home"><Logo /></Link>
        <nav aria-label="Main" className="hidden items-center lg:flex">{NAV.map(([h, l]) => <Link key={h} href={h} className="rounded-ctl px-3 py-2 text-sm font-medium text-soft transition-colors hover:text-ink">{l}</Link>)}</nav>
        <div className="hidden max-w-md flex-1 md:block">{search && <SearchBox />}</div>
        <div className="ml-auto flex items-center gap-1">
          <Link href="/cart" aria-label={`Cart, ${c?.cart ?? 0} items`} className="btn btn-ghost relative w-10 px-0"><ShoppingCart className="size-5" /><Count n={c?.cart ?? 0} /></Link>
          {u ? <><Link href="/account/notifications" aria-label={`Notifications, ${c!.unread} unread`} className="btn btn-ghost relative w-10 px-0"><Bell className="size-5" /><Count n={c!.unread} /></Link><UserMenu u={u} /></>
            : <><Link href="/login" className="btn btn-ghost hidden sm:inline-flex">Sign in</Link><Link href="/signup" className="btn btn-primary">Sign up</Link></>}
          <Menu label="Open menu" className="lg:hidden" panel="right-0 w-56" summary={<span className="btn btn-ghost w-10 px-0"><Burger className="size-5" /></span>}>{NAV.map(([h, l]) => <MenuLink key={h} href={h}>{l}</MenuLink>)}{!u && <MenuLink href="/login">Sign in</MenuLink>}</Menu>
        </div>
      </div>
      {search && <div className="wrap pb-3 md:hidden"><SearchBox /></div>}
    </header>
  );
}
export function UserMenu({ u }: { u: User }) {
  return <Menu label="Your account" className="ml-1" summary={<Avatar name={u.username} file={u.avatar_file} />}>
    <p className="px-4 pt-1.5 pb-2.5"><span className="block truncate font-semibold">{u.username}</span><span className="text-[13px] text-faint">{u.role === "founder" ? "Founder" : (u.staff_role ?? (u.seller_status === "approved" ? "Seller" : "Member"))}</span></p>
    <div className="border-t border-line py-1.5"><MenuLink href="/account/orders">Orders</MenuLink><MenuLink href="/account/messages">Messages</MenuLink><MenuLink href="/account">Account</MenuLink></div>
    <div className="border-t border-line py-1.5"><MenuLink href={u.seller_status === "approved" ? "/sell/dashboard" : "/sell"}>{u.seller_status === "approved" ? "Seller dashboard" : "Become a seller"}</MenuLink>{isStaff(u) && <MenuLink href="/admin">Admin panel</MenuLink>}</div>
    <form action={logout} className="border-t border-line pt-1.5"><button className="block w-full px-4 py-2 text-left text-sm hover:bg-line">Sign out</button></form>
  </Menu>;
}
export async function Announcement() { const s = await settings(); return s.announcement ? <div className="border-b border-line bg-accent-dim"><p className="wrap py-2.5 text-center text-sm text-accent">{s.announcement}</p></div> : null; }
export function Footer() {
  const cols: [string, [string, string][]][] = [["Marketplace", [["/browse", "Browse all"], ["/how-it-works", "How it works"], ["/legal/buyer-protection", "Buyer protection"], ["/donate", "Donate"]]], ["Selling", [["/sell", "Become a seller"], ["/legal/seller-rules", "Seller rules"], ["/legal/seller-agreement", "Seller agreement"], ["/legal/prohibited-products", "Prohibited products"]]], ["Help", [["/support", "Support"], ["/assistant", "Lootera assistant"], ["/legal/refunds", "Refunds"], ["/legal/disputes", "Disputes"]]], ["Company", [["/legal/about", "About"], ["/legal/terms", "Terms of Service"], ["/legal/privacy", "Privacy"], ["/legal/cookies", "Cookies"]]]];
  return <footer className="mt-20 border-t border-line bg-surface"><div className="wrap grid gap-10 py-12 md:grid-cols-[1.4fr_3fr]"><div><Logo /><p className="mt-3 max-w-[34ch] text-sm text-soft">Digital goods from independent sellers, with your payment held until you confirm delivery.</p></div><div className="grid grid-cols-2 gap-8 sm:grid-cols-4">{cols.map(([t, l]) => <div key={t}><h2 className="text-sm font-semibold tracking-normal">{t}</h2><ul className="mt-3 space-y-2.5">{l.map(([h, n]) => <li key={h}><Link href={h} className="text-sm text-soft hover:text-ink">{n}</Link></li>)}</ul></div>)}</div></div><div className="border-t border-line"><p className="wrap py-5 text-[13px] text-faint">Lootera is independent and not affiliated with or endorsed by any game publisher. Game names and logos belong to their owners.</p></div></footer>;
}
