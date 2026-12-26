import { notFound } from "next/navigation";
import { closeOwnTicket, replyTicket } from "@/app/actions/support";
import { Form } from "@/components/form";
import { Refresher } from "@/components/refresher";
import { TicketThread } from "@/components/ticket-thread";
import { PageHead, Status } from "@/components/ui";
import { requireUser } from "@/server/session";
import { ticketFor, ticketMessages } from "@/server/support";
export const metadata = { title: "Support request", robots: { index: false }, referrer: "no-referrer" as const };
export default async function Page({ params }: { params: Promise<{ token: string }> }) { const { token } = await params, u = await requireUser(`/support/${token}`), t = await ticketFor(u.id, token); if (!t) notFound(); const ms = t.status === "closed" ? [] : await ticketMessages(t.id, false); return <div className="wrap max-w-3xl py-10"><PageHead title={t.subject} sub={`Ticket #${t.number}`} crumbs={[["Support", "/support"], [`#${t.number}`, ""]]}><Status s={t.status} label={t.status === "awaiting_response" ? "Your turn" : undefined} />{t.status !== "closed" && <Form action={closeOwnTicket} submit="Close request" tone="plain" size="sm" className="" confirm="Close this request? We email you the transcript and delete the conversation."><input type="hidden" name="token" value={token} /></Form>}</PageHead><div className="card">{t.status === "closed" ? <p className="p-6 text-soft">This request is closed. The transcript is in your email and we deleted our copy.</p> : <><TicketThread ms={ms} viewer="member" /><div className="border-t border-line p-5"><Form action={replyTicket} submit="Send" reset className="space-y-3"><input type="hidden" name="token" value={token} /><textarea name="body" aria-label="Reply" required maxLength={8000} className="field" placeholder="Write a reply" /></Form></div><Refresher ms={10000} /></>}</div></div>; }
