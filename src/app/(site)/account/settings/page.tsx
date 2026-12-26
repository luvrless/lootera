import { requestData, saveProfile } from "@/app/actions/account";
import { Form } from "@/components/form";
import { DeleteAccount } from "@/components/security";
import { Field, PageHead, Section } from "@/components/ui";
import { Images } from "@/components/upload";
import { requireUser } from "@/server/session";
export const metadata = { title: "Settings" };
export default async function Page() { const u = await requireUser("/account/settings"); return <><PageHead title="Settings" /><div className="space-y-5"><Section title="Profile"><div className="p-5"><Form action={saveProfile} submit="Save profile" className="space-y-5"><div className="flex flex-wrap gap-8"><Images name="avatar" max={1} label="Picture" initial={u.avatar_file ? [u.avatar_file] : []} /><Images name="banner" max={1} label="Store banner" initial={u.banner_file ? [u.banner_file] : []} /></div><Field label="About you" hint="Shown on your store page. Up to 600 characters."><textarea name="bio" defaultValue={u.bio} maxLength={600} className="field" /></Field></Form></div></Section><Section title="Your data"><div className="p-5"><Form action={requestData} submit="Email me my data" tone="plain"><p className="text-sm text-soft">Get a file with your profile, sign-ins, orders, payments and reviews.</p></Form></div></Section><Section title="Delete account"><div className="p-5"><DeleteAccount /></div></Section></div></>; }
