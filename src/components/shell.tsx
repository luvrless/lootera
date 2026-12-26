import Link from "@/components/link";
import { Bell, BookOpen, Bot, ChartNoAxesColumn, CircleQuestionMark, LifeBuoy, Menu as Burger, Package, ReceiptText, ScrollText, ShoppingCart, Store, Tags, type LucideIcon } from "lucide-react";
import { logout } from "@/app/actions/auth";
import { isStaff } from "@/lib/permissions";
import { one, q } from "@/server/db";
import { currentUser, type User } from "@/server/session";
import { payMode } from "@/server/paymode";
import { settings } from "@/server/settings";
import { Logo, Tile } from "./glyph";
import { Caret, Menu, MenuLink } from "./menu";
import { SearchBox } from "./search-box";
import { Avatar } from "./ui";
type Item = [string, string, string, LucideIcon];
const HELP: Item[] = [["/docs/how-it-works", "How it works", "From picking a listing to paying the seller", CircleQuestionMark], ["/docs", "Docs", "Short guides to buying and selling", BookOpen], ["/support", "Support", "Ask a staff member", LifeBuoy], ["/assistant", "Assistant", "Quick answers, day or night", Bot]];
const START: Item[] = [["/sell", "Start selling", "Keep your full listing price", Store], ["/docs/fees", "Fees and prices", "Who pays what", ReceiptText], ["/legal/seller-rules", "Seller rules", "How to list and deliver", ScrollText]];
const STUDIO: Item[] = [["/sell/dashboard", "Dashboard", "Sales and earnings", ChartNoAxesColumn], ["/sell/orders", "Orders", "What needs delivering", Package], ["/sell/listings", "Listings", "Prices and stock", Tags]];
type Game = { slug: string; name: string; hue: number; glyph: string };
const Rows = ({ items }: { items: Item[] }) => <>{items.map(([h, l, d, I]) => <Link key={h} href={h} className="flex items-center gap-3 rounded-ctl px-3 py-2.5 transition-colors hover:bg-line"><I className="size-5 shrink-0 text-accent" aria-hidden /><span className="min-w-0"><span className="block text-sm font-medium">{l}</span><span className="block text-[13px] text-faint">{d}</span></span></Link>)}</>;
const Games = ({ games }: { games: Game[] }) => <><div className="grid grid-cols-2 gap-1">{games.map((g) => <Link key={g.slug} href={`/c/${g.slug}`} className="flex items-center gap-2.5 rounded-ctl p-2 text-sm font-medium transition-colors hover:bg-line"><Tile hue={g.hue} glyph={g.glyph} className="size-9 shrink-0 rounded-lg" size="w-3/5" /><span className="truncate">{g.name}</span></Link>)}</div><Link href="/browse" className="btn btn-ghost mt-2 w-full">Browse everything</Link></>;
const Drop = ({ label, panel, children }: { label: string; panel: string; children: React.ReactNode }) => <Menu label={label} panel={`left-0 px-1.5 ${panel}`} summary={<span className="flex items-center gap-1 rounded-ctl px-3 py-2 text-sm font-medium text-soft transition-colors group-open/menu:bg-raised group-open/menu:text-ink hover:text-ink">{label}<Caret /></span>}>{children}</Menu>;
const Part = ({ title, children }: { title: string; children: React.ReactNode }) => <details name="main-menu" className="fold border-b border-line last:border-0"><summary className="min-h-12 px-3 text-[15px] font-semibold">{title}</summary><div className="pb-3">{children}</div></details>;
const Count = ({ n }: { n: number }) => (n ? <span className="num absolute -top-0.5 -right-0.5 min-w-[18px] rounded-full bg-accent px-1 text-center text-[11px] leading-[18px] font-bold text-accent-ink">{n > 99 ? "99+" : n}</span> : null);
export async function Header({ search = true }: { search?: boolean }) {
  const u = await currentUser();
  const [games, c] = await Promise.all([q<Game>(`SELECT slug, name, hue, glyph FROM categories WHERE kind='game' AND active ORDER BY sort_order, name LIMIT 8`), u ? one<{ cart: number; unread: number }>(`SELECT (SELECT count(*) FROM cart_items WHERE user_id=$1) cart, (SELECT count(*) FROM notifications WHERE user_id=$1 AND read_at IS NULL) unread`, [u.id]) : null]);
  const sell = u?.seller_status === "approved" ? STUDIO : START;
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg">
      <div className="wrap flex h-16 items-center gap-3 lg:gap-6">
        <Link href="/" aria-label="Lootera home"><Logo /></Link>
        <nav aria-label="Main" className="hidden items-center lg:flex"><Drop label="Browse" panel="w-[430px]"><Games games={games} /></Drop><Drop label="Sell" panel="w-[300px]"><Rows items={sell} /></Drop><Drop label="Help" panel="w-[320px]"><Rows items={HELP} /></Drop></nav>
        <div className="hidden max-w-md flex-1 md:block">{search && <SearchBox />}</div>
        <div className="ml-auto flex items-center gap-1">
          <Link href="/cart" aria-label={`Cart, ${c?.cart ?? 0} items`} className="btn btn-icon relative"><ShoppingCart className="size-5" /><Count n={c?.cart ?? 0} /></Link>
          {u ? <><Link href="/account/notifications" aria-label={`Notifications, ${c!.unread} unread`} className="btn btn-icon relative"><Bell className="size-5" /><Count n={c!.unread} /></Link><UserMenu u={u} /></>
            : <><Link href="/login" className="btn btn-ghost hidden sm:inline-flex">Sign in</Link><Link href="/signup" className="btn btn-primary">Sign up</Link></>}
          <Menu label="Main menu" className="!static lg:hidden" panel="inset-x-3 top-full max-h-[calc(100dvh-88px)] !overflow-y-auto px-1.5 sm:left-auto sm:w-[380px]" summary={<span className="btn btn-icon group-open/menu:bg-raised group-open/menu:text-ink"><Burger className="size-5" aria-hidden /></span>}>
            <Part title="Browse"><Games games={games} /></Part><Part title="Sell"><Rows items={sell} /></Part><Part title="Help"><Rows items={HELP} /></Part>
            {!u && <Link href="/login" className="btn btn-ghost my-1.5 w-full sm:hidden">Sign in</Link>}
          </Menu>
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
export async function Footer() {
  const direct = (await payMode()) === "direct";
  const cols: [string, [string, string][]][] = [["Marketplace", [["/browse", "Browse all"], ["/docs/how-it-works", "How it works"], ["/legal/buyer-protection", "Buyer protection"], ["/donate", "Donate"]]], ["Selling", [["/sell", "Become a seller"], ["/legal/seller-rules", "Seller rules"], ["/legal/seller-agreement", "Seller agreement"], ["/legal/prohibited-products", "Prohibited products"]]], ["Help", [["/support", "Support"], ["/docs", "Docs"], ["/assistant", "Lootera assistant"], ["/legal/refunds", "Refunds"], ["/legal/disputes", "Disputes"]]], ["Company", [["/legal/about", "About"], ["/legal/terms", "Terms of Service"], ["/legal/privacy", "Privacy"], ["/legal/cookies", "Cookies"]]]];
  return <footer className="mt-20 border-t border-line bg-surface"><div className="wrap grid gap-10 py-12 md:grid-cols-[1.4fr_3fr]"><div><Logo /><p className="mt-4 max-w-[34ch] text-sm text-soft">{direct ? "Digital goods from reviewed, independent sellers." : "Digital goods from independent sellers, with your payment held until you confirm delivery."}</p></div><div className="grid grid-cols-2 gap-8 sm:grid-cols-4">{cols.map(([t, l]) => <div key={t}><h2 className="text-sm font-semibold tracking-normal">{t}</h2><ul className="mt-3 space-y-2.5">{l.map(([h, n]) => <li key={h}><Link href={h} className="text-sm text-soft hover:text-ink">{n}</Link></li>)}</ul></div>)}</div></div><div className="border-t border-line"><p className="wrap py-5 text-[13px] text-faint">Lootera is independent and not affiliated with or endorsed by any game publisher. Game names and logos belong to their owners.</p></div></footer>;
}
