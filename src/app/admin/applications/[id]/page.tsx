import { notFound } from "next/navigation";
import { applicationDecide } from "@/app/actions/admin";
import { Form } from "@/components/form";
import { Field, PageHead, Rows, Section, Status } from "@/components/ui";
import { dateTime } from "@/lib/format";
import { open } from "@/server/crypto";
import { one } from "@/server/db";
import { audit } from "@/server/guard";
import { ageOn } from "@/server/sellers";
import { requireStaff } from "@/server/session";
export const metadata = { title: "Application" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireStaff("sellers.review"), { id } = await params; if (!/^[0-9a-f-]{36}$/i.test(id)) notFound(); const a = await one<Record<string, string> & { created_at: Date; guardian_required: boolean }>(`SELECT a.*, u.username, r.username reviewer FROM seller_applications a JOIN users u ON u.id=a.user_id LEFT JOIN users r ON r.id=a.reviewed_by WHERE a.id=$1`, [id]); if (!a) notFound(); await audit(me, "application.viewed", ["application", id]);
  const x = (v: string) => open(v, `application:${a.user_id}`), birth = x(a.birth_date_enc), T = ({ t, b }: { t: string; b: string }) => <div><h3 className="text-sm font-medium text-faint">{t}</h3><p className="mt-1 whitespace-pre-wrap">{b || "Not given"}</p></div>;
  return <><PageHead crumbs={[["Applications", "/admin/applications"], [a.username, ""]]} title={a.username} sub={`Sent ${dateTime(a.created_at)}`}><Status s={a.status} /></PageHead><div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_400px]"><div className="space-y-5"><Section title="Identity"><Rows items={[["Legal name", x(a.legal_name_enc)], ["Date of birth", `${birth}, age ${ageOn(birth)}`], ["Country", a.country], ...(a.guardian_required ? [["Guardian", a.guardian_contact_enc ? x(a.guardian_contact_enc) : "Missing"] as [string, string]] : [])]} /></Section><div className="card space-y-5 p-5"><T t="What they want to sell" b={a.products} /><T t="About them" b={a.intro} /><T t="Selling experience" b={a.experience} />{a.applicant_reply && <T t="Answer to your question" b={a.applicant_reply} />}</div></div>
    <aside>{["approved", "rejected"].includes(a.status) ? <Section title="Decision"><Rows items={[["Decided by", a.reviewer], ["Message", a.staff_message ?? "None"], ["Internal note", a.internal_note ?? "None"]]} /></Section> : <Section title="Decide"><div className="p-5"><Form action={applicationDecide} submit="Save decision"><input type="hidden" name="id" value={id} /><Field label="Decision"><select name="status" className="field" defaultValue="under_review"><option value="under_review">Mark as under review</option><option value="info_required">Ask for more information</option><option value="approved">Approve</option><option value="rejected">Reject</option></select></Field><Field label="Message to the applicant" hint="Required when asking or rejecting."><textarea name="message" maxLength={2000} className="field" /></Field><Field label="Internal note"><textarea name="note" maxLength={2000} defaultValue={a.internal_note ?? ""} className="field min-h-20!" /></Field></Form></div></Section>}</aside></div></>;
}
