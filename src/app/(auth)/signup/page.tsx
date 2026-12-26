import { redirect } from "next/navigation";
import { SignupForm } from "@/components/signup-form";
import { currentUser } from "@/server/session";
export const metadata = { title: "Create account" };
export default async function Page() { const u = await currentUser(); if (u?.email_verified_at) redirect("/account"); return <SignupForm />; }
