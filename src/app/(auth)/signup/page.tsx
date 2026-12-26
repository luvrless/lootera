import { meta } from "@/lib/meta";
import { redirect } from "@/lib/go";
import { SignupForm } from "@/components/signup-form";
import { currentUser } from "@/server/session";
export const metadata = meta("signup", "/signup");
export default async function Page() { const u = await currentUser(); if (u?.email_verified_at) redirect("/account"); return <SignupForm />; }
