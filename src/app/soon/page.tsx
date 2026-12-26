import { Info, LifeBuoy } from "lucide-react";
import { AccountMenu } from "@/components/account-menu";
import Link from "@/components/link";
import { Window } from "@/components/window";
import { currentUser } from "@/server/session";
import { settings } from "@/server/settings";
export const metadata = { title: { absolute: "Lootera: coming soon" } };
const FACTS: [string, string][] = [["What is Lootera?", "A marketplace for digital goods: game items, keys, currency and services from independent sellers."], ["Can I join already?", "Yes. Create your account now and your username is yours when we open."], ["When does it open?", "There is no date yet. This page changes as soon as we do."], ["Need something?", "Write to us with the Support button. You need an account, so the conversation stays private."]];
export default async function Soon() {
  const u = await currentUser(), s = await settings();
  return <main className="flex min-h-dvh flex-col px-5 pt-5 pb-6 sm:px-8">
    <div className="flex justify-end"><AccountMenu name={u?.username} signups={s.signups_open} /></div>
    <div className="m-auto flex w-full max-w-[620px] flex-col items-center py-8 text-center">
      <img src="/brand/banner.png" alt="Lootera.shop" width={1600} height={987} className="h-auto w-full max-w-[540px]" />
      <h1 className="mt-6 text-5xl font-bold sm:text-6xl">Coming soon</h1>
      <p className="mt-4 max-w-[42ch] text-lg text-soft">{!u ? "A new home for digital goods. Create your account now and be ready when we open." : u.email_verified_at ? "Your account is ready. You can start as soon as we open." : <>Your account is created. <Link href="/verify-email" className="link">Verify your email</Link> to finish.</>}</p>
      <div className="mt-8 flex w-full flex-col justify-center gap-3 sm:w-auto sm:flex-row"><Link href="/support" className="btn btn-primary btn-lg"><LifeBuoy className="size-5" aria-hidden />Support</Link>
        <Window title="About Lootera" className="btn btn-plain btn-lg" label={<><Info className="size-5" aria-hidden />Info</>}><dl className="space-y-4">{FACTS.map(([q, a]) => <div key={q}><dt className="font-semibold">{q}</dt><dd className="mt-1 text-soft">{a}</dd></div>)}</dl></Window></div>
    </div>
    <nav aria-label="Legal" className="flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm text-faint">{[["Terms", "/legal/terms"], ["Privacy", "/legal/privacy"], ["Cookies", "/legal/cookies"], ["About", "/legal/about"]].map(([t, h]) => <Link key={h} href={h} className="hover:text-ink">{t}</Link>)}</nav>
  </main>;
}
