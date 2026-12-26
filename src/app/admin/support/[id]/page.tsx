import Link from "@/components/link";
import { notFound } from "next/navigation";
import { ticketClose, ticketUpdate } from "@/app/actions/admin";
import { Form } from "@/components/form";
import { Refresher } from "@/components/refresher";
import { StaffReply } from "@/components/staff-reply";
import { TicketThread } from "@/components/ticket-thread";
import { Field, PageHead, Rows, Section, Status } from "@/components/ui";
import { dateTime } from "@/lib/format";
import { q } from "@/server/db";
import { requireStaff } from "@/server/session";
import { PRIORITIES, TICKET_CATEGORIES, TICKET_STATUS, ticketById, ticketMessages } from "@/server/support";
export const metadata = { title: "Support request" };
const cap = (s: string) => (s[0].toUpperCase() + s.slice(1)).replace(/_/g, " ");
export default async function Page({ params }: { params: Promise<{ id: string }> }) { await requireStaff("support.manage"); const { id } = await params, t = /^[0-9a-f-]{36}$/i.test(id) ? await ticketById(id) : null; if (!t) notFound(); const closed = t.status === "closed"; const [ms, staff] = await Promise.all([ticketMessages(id, true), q<{ id: string; username: string }>(`SELECT u.id,u.username FROM users u LEFT JOIN staff_roles r ON r.id=u.staff_role_id WHERE u.status='active' AND (u.role='founder' OR 'support.manage'=ANY(r.permissions)) ORDER BY 2`)]);
  return <><PageHead crumbs={[["Support", "/admin/support"], [`#${t.number}`, ""]]} title={t.subject}><Status s={t.status} /></PageHead><div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]"><div className="card">{closed ? <p className="p-6 text-soft">Closed {dateTime(t.closed_at)}. The transcript was sent to the member and the conversation was deleted.</p> : <><TicketThread ms={ms} viewer="staff" /><div className="border-t border-line p-5"><StaffReply id={id} /></div><Refresher ms={12000} /></>}</div><aside className="space-y-5"><Section title="Request"><Rows items={[["Member", <Link key="m" className="link" href={`/admin/users/${t.user_id}`}>{t.username}</Link>], ["Topic", TICKET_CATEGORIES[t.category as "other"]], ["Opened", dateTime(t.created_at)]]} /></Section>{!closed && <Section title="Manage"><div className="p-5"><Form action={ticketUpdate} submit="Save" tone="plain"><input type="hidden" name="id" value={id} /><Field label="Status"><select name="status" defaultValue={t.status} className="field">{TICKET_STATUS.map((s) => <option key={s} value={s}>{cap(s)}</option>)}</select></Field><Field label="Priority"><select name="priority" defaultValue={t.priority} className="field">{PRIORITIES.map((s) => <option key={s} value={s}>{cap(s)}</option>)}</select></Field><Field label="Assigned to"><select name="assignee" defaultValue={t.assigned_to ?? ""} className="field"><option value="">Nobody</option>{staff.map((s) => <option key={s.id} value={s.id}>{s.username}</option>)}</select></Field></Form><Form action={ticketClose} submit="Close and send transcript" tone="bad" className="mt-5 border-t border-line pt-5" confirm="Close this request? The member gets a transcript and the conversation is deleted."><input type="hidden" name="id" value={id} /></Form></div></Section>}</aside></div></>; }
