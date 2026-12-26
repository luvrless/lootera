import { Announcement, Footer, Header } from "@/components/shell";
import { isStaff } from "@/lib/permissions";
import { currentUser } from "@/server/session";
import { settings } from "@/server/settings";
export default async function Site({ children }: { children: React.ReactNode }) {
  if ((await settings()).maintenance_mode && !isStaff(await currentUser())) return <main className="wrap grid min-h-screen place-items-center text-center"><div><h1 className="text-3xl font-semibold">Back shortly</h1><p className="mx-auto mt-2 max-w-[44ch] text-soft">Lootera is down for maintenance. Orders and held payments are safe, and review periods will not run out early.</p><a href="/login" className="link mt-6 inline-block text-sm">Staff sign in</a></div></main>;
  return <><a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-accent focus:p-3 focus:text-accent-ink">Skip to content</a><Announcement /><Header /><main id="main" className="min-h-[60svh]">{children}</main><Footer /></>;
}
