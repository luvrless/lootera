import { meta } from "@/lib/meta";
import Link from "@/components/link";
import { forgot } from "@/app/actions/auth";
import { Form } from "@/components/form";
export const metadata = meta("forgot", "/forgot");
export default function Page() { return <><h1 className="text-2xl font-semibold">Reset your password</h1><p className="mt-1 mb-6 text-soft">Enter your account email and we will send a code.</p><Form action={forgot} submit="Send code" size="full"><label className="block"><span className="label">Email</span><input name="email" type="email" className="field" required autoComplete="email" autoFocus /></label></Form><p className="mt-5 text-sm"><Link className="link" href="/login">Back to sign in</Link></p></>; }
