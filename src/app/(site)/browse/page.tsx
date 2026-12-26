import { meta } from "@/lib/meta";
import { Results } from "@/components/results";
import { PageHead } from "@/components/ui";
export const metadata = meta("browse", "/browse");
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) { const v = await searchParams; return <div className="wrap py-8">{v.welcome && <p className="mb-6 rounded-ctl bg-good-dim px-4 py-3 text-sm text-good">Your email is verified. Welcome to Lootera.</p>}<PageHead title={v.q ? `Results for "${v.q}"` : "Browse the marketplace"} /><Results base="/browse" v={v} /></div>; }
