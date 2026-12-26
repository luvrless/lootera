import { Assistant } from "@/components/assistant";
import { PageHead } from "@/components/ui";
import { aiMessages, aiReady, convFor } from "@/server/ai";
import { requireStaff } from "@/server/session";
import { redirect } from "next/navigation";
export const metadata = { title: "Ask about the platform" };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) { const u = await requireStaff("ai.manage"); if (u.role !== "founder") redirect("/admin/no-access"); const id = (await searchParams).id ?? "", c = /^[0-9a-f-]{36}$/i.test(id) ? await convFor(u.id, id) : null; return <div className="max-w-3xl"><PageHead crumbs={[["Assistant", "/admin/ai"], ["Founder", ""]]} title="Ask about the platform" sub="Reads totals, queues and the audit log. It cannot change anything." />{aiReady() ? <Assistant scope="founder" id={c?.id} initial={c ? await aiMessages(c.id) : []} mode={c?.mode} prompts={["How did the last 30 days go?", "What needs my attention today?", "Which categories sell best?"]} /> : <p className="card p-6">Set DEEPSEEK_API_KEY on the server to use this.</p>}</div>; }
