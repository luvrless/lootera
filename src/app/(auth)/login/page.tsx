import { meta } from "@/lib/meta";
import Link from "@/components/link";
import { redirect } from "@/lib/go";
import { login } from "@/app/actions/auth";
import { Form } from "@/components/form";
import { PasskeyLogin } from "@/components/passkeys";
import { currentUser } from "@/server/session";
export const metadata = meta("login", "/login");
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const s = await searchParams; if (await currentUser()) redirect("/account");
  return <><h1 className="text-2xl font-semibold">Sign in</h1><p className="mt-1 mb-6 text-soft">New here? <Link className="link" href="/signup">Create an account</Link></p>
    {s.reset && <p className="mb-5 rounded-ctl bg-good-dim px-4 py-3 text-sm text-good">Password changed. Sign in with the new one.</p>}
    <Form action={login} submit="Sign in" size="full"><input type="hidden" name="next" value={s.next ?? "/"} />
      <label className="block"><span className="label">Email or username</span><input name="identifier" className="field" required autoComplete="username" autoFocus /></label>
      <label className="block"><span className="flex justify-between"><span className="label">Password</span><Link href="/forgot" className="link text-sm">Forgot it?</Link></span><input name="password" type="password" className="field" required autoComplete="current-password" /></label></Form><PasskeyLogin next={s.next ?? "/"} /></>;
}
