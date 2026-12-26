import { meta } from "@/lib/meta";
import Link from "@/components/link";
import { Plus } from "lucide-react";
import { deleteAiChat } from "@/app/actions/support";
import { Assistant } from "@/components/assistant";
import { Form } from "@/components/form";
import { aiMessages, aiReady, convFor, type Conv } from "@/server/ai";
import { q } from "@/server/db";
import { requireUser } from "@/server/session";
export const metadata = meta("assistant", "/assistant");
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const u = await requireUser("/assistant"), id = (await searchParams).id ?? ""; const c = /^[0-9a-f-]{36}$/i.test(id) ? await convFor(u.id, id) : null; const [ms, list] = await Promise.all([c ? aiMessages(c.id) : [], q<Conv>(`SELECT * FROM ai_conversations WHERE user_id=$1 AND scope='member' ORDER BY updated_at DESC LIMIT 30`, [u.id])]);
  return <div className="wrap grid gap-8 py-8 lg:grid-cols-[240px_minmax(0,720px)]"><aside><a href="/assistant" className="btn btn-plain w-full"><Plus className="size-4" />New chat</a><ul className="mt-4 hidden space-y-0.5 lg:block">{list.map((x) => <li key={x.id}><Link href={`/assistant?id=${x.id}`} aria-current={x.id === c?.id ? "page" : undefined} className={`block truncate rounded-ctl px-3 py-2 text-sm ${x.id === c?.id ? "bg-raised" : "text-soft hover:bg-surface"}`}>{x.title}</Link></li>)}</ul></aside><div><div className="mb-4 flex items-center justify-between gap-4"><h1 className="text-2xl font-semibold">Lootera assistant</h1>{c && <Form action={deleteAiChat} submit="Delete chat" tone="ghost" size="sm" className="" confirm="Delete this chat for good?"><input type="hidden" name="id" value={c.id} /></Form>}</div>{aiReady() ? <Assistant key={c?.id ?? "new"} id={c?.id} mode={c?.mode} initial={ms} prompts={["Where is my last order?", "What happens if a seller does not deliver?", "How do I start selling?"]} /> : <div className="card p-6"><p className="font-semibold">The assistant is not switched on yet</p><p className="mt-1 mb-4 text-soft">Our support team can help you in the meantime.</p><Link className="btn btn-primary" href="/support">Contact support</Link></div>}<p className="mt-3 text-[13px] text-faint">Answers come from an AI and can be wrong. Messages are processed by DeepSeek, and staff may join a chat to help.</p></div></div>;
}
