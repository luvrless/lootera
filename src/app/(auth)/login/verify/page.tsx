import Link from "@/components/link";
import { loginSecond } from "@/app/actions/auth";
import { Form } from "@/components/form";
export const metadata = { title: "Two-factor code" };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  return <><h1 className="text-2xl font-semibold">Enter your code</h1><p className="mt-1 mb-6 text-soft">Open your authenticator app, or use one of your recovery codes.</p><Form action={loginSecond} submit="Continue" size="full"><input type="hidden" name="next" value={(await searchParams).next ?? "/"} /><label className="block"><span className="label">Code</span><input name="code" className="field num text-lg tracking-widest" required autoComplete="one-time-code" autoFocus maxLength={14} /></label></Form><p className="mt-5 text-sm"><Link className="link" href="/login">Start again</Link></p></>;
}
