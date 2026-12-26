import { BotEditor } from "@/components/bot-editor";
import { PageHead } from "@/components/ui";
import type { BotRule } from "@/server/chat";
import { one } from "@/server/db";
import { requireSeller } from "@/server/session";
export const metadata = { title: "Reply bot" };
export default async function Page() { const u = await requireSeller(); const b = await one<{ enabled: boolean; rules: BotRule[] }>(`SELECT enabled, rules FROM seller_bots WHERE seller_id=$1`, [u.id]); return <div className="max-w-3xl"><PageHead title="Reply bot" sub="Sends messages in your order chats when something happens. Buyers see that the reply is automatic. It cannot deliver orders, move money or see other sellers." /><BotEditor initial={b?.rules ?? []} enabled={b?.enabled ?? false} /></div>; }
