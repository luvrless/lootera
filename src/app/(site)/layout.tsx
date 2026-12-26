import Link from "@/components/link";
import { Logo } from "@/components/glyph";
import { Announcement, Footer, Header } from "@/components/shell";
import { AccountMenu } from "@/components/account-menu";
import { isStaff } from "@/lib/permissions";
import { currentUser } from "@/server/session";
import { settings } from "@/server/settings";
export default async function Site({ children }: { children: React.ReactNode }) {
  const s = await settings(), me = await currentUser();
  // Before launch, support and the legal pages stay open but without the shop around them.
  if (s.coming_soon && me?.role !== "founder") return <div className="flex min-h-dvh flex-col"><header className="border-b border-line"><div className="wrap flex h-16 items-center justify-between gap-3"><Link href="/" aria-label="Lootera home"><Logo /></Link><AccountMenu name={me?.username} signups={s.signups_open} /></div></header><main id="main" className="grow">{children}</main></div>;
  if (s.maintenance_mode && !isStaff(me)) return <main className="wrap grid min-h-screen place-items-center text-center"><div><h1 className="text-3xl font-semibold">Back shortly</h1><p className="mx-auto mt-2 max-w-[44ch] text-soft">Lootera is down for maintenance. Your orders are safe, and review periods will not run out early.</p><a href="/login" className="link mt-6 inline-block text-sm">Staff sign in</a></div></main>;
  return <><a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-accent focus:p-3 focus:text-accent-ink">Skip to content</a>{s.coming_soon && <p className="border-b border-line bg-warn-dim px-4 py-2 text-center text-sm text-warn">Coming soon is on. Only you can see the site. <Link href="/admin/settings" className="underline">Change it</Link></p>}<Announcement /><Header /><main id="main" className="min-h-[60svh]">{children}</main><Footer /></>;
}
