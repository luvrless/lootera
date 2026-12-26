import { CircleUser, LogIn, UserPlus } from "lucide-react";
import { logout } from "@/app/actions/auth";
import Link from "./link";
import { Caret, Menu } from "./menu";
const row = "flex w-full items-center gap-3 px-4 py-3 text-left text-sm font-medium hover:bg-line";
/** Sign in and sign up in one dropdown. Members see their name and Sign out. */
export function AccountMenu({ name, signups = true }: { name?: string; signups?: boolean }) {
  return <Menu label="Account" panel="right-0 w-56" summary={<span className="btn btn-plain cursor-pointer"><CircleUser className="size-5" aria-hidden /><span className="max-w-[140px] truncate">{name ?? "Account"}</span><Caret /></span>}>
    {name ? <form action={logout}><button className={row}>Sign out</button></form> : <>
      <Link href="/login" className={row}><LogIn className="size-4 text-accent" aria-hidden />Sign in</Link>
      {signups && <Link href="/signup" className={row}><UserPlus className="size-4 text-accent" aria-hidden />Sign up</Link>}</>}
  </Menu>;
}
