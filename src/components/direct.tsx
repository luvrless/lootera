import { ExternalLink, HandCoins, TriangleAlert, Wallet } from "lucide-react";
import { cancelUnpaid, paidDirect } from "@/app/actions/market";
import { cancelSale, paymentArrived, paymentMissing } from "@/app/actions/seller";
import { dateTime, money } from "@/lib/format";
import { PAY_LABEL } from "@/lib/pay";
import { orderPayTo } from "@/server/direct";
import type { Order } from "@/server/orders";
import { payMode } from "@/server/paymode";
import { Window } from "./window";
import { Arrived, CopyButton } from "./copy";
import { Form } from "./form";
import { Field, Section } from "./ui";

/** Shown wherever our texts describe the payment hold, while buyers pay sellers directly. */
export async function DirectNote({ className = "" }: { className?: string }) {
  if ((await payMode()) !== "direct") return null;
  return <div className={`flex gap-3 rounded-card bg-warn-dim px-5 py-4 text-sm text-warn ${className}`}><TriangleAlert className="size-5 shrink-0" aria-hidden /><p><b>Right now, buyers pay sellers directly.</b> Lootera does not hold these payments, charges no service fee, and cannot refund them. What we say about held payments and refunds applies once payments through Lootera are switched on. Only pay with the details shown on your order page, never with details sent in chat.</p></div>;
}
const Line = ({ label, value, copy = value }: { label: string; value: string; copy?: string }) => <div className="flex items-center justify-between gap-3 rounded-ctl bg-raised px-4 py-2.5"><div className="min-w-0"><p className="text-[13px] text-faint">{label}</p><p className="num font-medium break-words">{value}</p></div><CopyButton text={copy} label={label.toLowerCase()} /></div>;

export function PayPanel({ o, other }: { o: Order; other: string }) {
  const m = orderPayTo(o), total = money(o.total_cents, o.currency);
  if (o.buyer_paid_at) return <div className="card p-5"><Arrived at={new Date(o.buyer_paid_at).toISOString()} /><p className="font-semibold">Waiting for {other} to confirm your payment</p><p className="mt-1 text-soft">You marked {total} as paid on {dateTime(o.buyer_paid_at)} ({o.buyer_paid_with}). We email you as soon as it is confirmed. If nothing happens within 24 hours, you can report a problem here.</p></div>;
  const fresh = Date.now() - new Date(o.created_at).getTime() < 20_000;
  return <Section title={`Pay ${other} ${total}`}><div className="space-y-5 p-4 sm:p-5">
    {o.pay_rejected_at && <p className="rounded-ctl bg-bad-dim px-4 py-3 text-sm text-bad">{other} did not find your payment. Check where it went, then mark it as paid again. If you did pay, report a problem below.</p>}
    <p className="text-sm text-soft">You pay the seller directly{o.pay_by && <>, before <b className="text-ink">{dateTime(o.pay_by)}</b></>}. <b className="text-ink">Lootera does not hold this money and cannot refund it.</b></p>
    <Window title="Checkout" label={<><Wallet className="size-5" aria-hidden />Pay now</>} start={fresh}><div className="space-y-5">
      <div className="text-center"><p className="text-sm text-soft">{o.snapshot.title}{o.quantity > 1 && `, ${o.quantity} pieces`}</p><p className="num mt-1 text-4xl font-bold">{total}</p><p className="mt-1 text-sm text-faint">to {other}</p></div>
      <div className="grid gap-2"><Line label="Amount" value={total} copy={(o.total_cents / 100).toFixed(2)} /><Line label="Reference, add it to your payment" value={`Lootera ${o.number}`} /></div>
      <div className="space-y-2">{m.map((x) => <a key={x.kind} className="btn btn-primary btn-lg w-full" href={`/api/pay/${o.number}/${x.kind}`} target="_blank" rel="noreferrer noopener">Pay with {PAY_LABEL[x.kind]}<ExternalLink className="size-4" aria-hidden /></a>)}</div>
      <p className="text-[13px] text-faint">Only pay if you trust this seller, and use a method with its own buyer protection where you can.</p>
      <div className="border-t border-line pt-5"><Form action={paidDirect} submit="I have paid" tone="plain" size="full" confirm={`Did you send ${total} to ${other}? The seller will check that it arrived.`}><input type="hidden" name="order" value={o.id} />{m.length > 1 ? <Field label="How you paid"><select name="kind" required className="field">{m.map((x) => <option key={x.kind} value={x.kind}>{PAY_LABEL[x.kind]}</option>)}</select></Field> : <input type="hidden" name="kind" value={m[0]?.kind} />}<Field label="Transaction number (optional)"><input name="reference" maxLength={80} autoComplete="off" className="field" /></Field></Form></div>
    </div></Window>
    <Form action={cancelUnpaid} submit="Cancel this order" tone="ghost" size="sm" className="" confirm="Cancel this order? Only do this if you have not paid."><input type="hidden" name="order" value={o.id} /></Form></div></Section>;
}
export function CheckPanel({ o, other }: { o: Order; other: string }) {
  const total = money(o.total_cents, o.currency), m = orderPayTo(o);
  return <Section title={o.buyer_paid_at ? `Did ${total} arrive?` : `Waiting for ${other} to pay`}><div className="space-y-5 p-4 sm:p-5">
    <p className="text-soft">{o.buyer_paid_at ? <>{other} says they sent <b className="text-ink">{total}</b> on {dateTime(o.buyer_paid_at)} ({o.buyer_paid_with}). Look in your own account, not at a screenshot. The reference should be <b className="text-ink">Lootera {o.number}</b>.</> : <>They can pay you with {m.map((x) => PAY_LABEL[x.kind]).join(", ")}. {o.pay_by && `If they do not, this order closes on ${dateTime(o.pay_by)} and your stock goes back on sale.`}</>}</p>
    <Form action={paymentArrived} submit={<><HandCoins className="size-4" aria-hidden />The money arrived</>} tone={o.buyer_paid_at ? "primary" : "plain"} confirm={`Is ${total} really in your account? ${o.snapshot.delivery === "instant" ? "The buyer gets the product at once." : "You then have to deliver."} This cannot be undone.`}><input type="hidden" name="order" value={o.id} /></Form>
    {o.buyer_paid_at && <details className="border-t border-line pt-4"><summary className="btn btn-ghost btn-sm">Nothing arrived?</summary><Form action={paymentMissing} submit="Tell the buyer" tone="plain" className="mt-3 space-y-3"><input type="hidden" name="order" value={o.id} /><input name="reason" required minLength={5} maxLength={300} placeholder="For example: no payment with this reference yet" aria-label="What is wrong" className="field" /></Form></details>}
    <CancelSale o={o} /></div></Section>;
}
export function CancelSale({ o }: { o: Order }) {
  const total = money(o.total_cents, o.currency), paid = o.status === "paid" || !!o.buyer_paid_at;
  return <details className="border-t border-line pt-4"><summary className="btn btn-ghost btn-sm">Cancel this order</summary>{paid && <p className="mt-3 text-sm text-warn">Send {total} back to the buyer first. Lootera cannot do it for you.</p>}<Form action={cancelSale} submit="Cancel order" tone="bad" className="mt-3 space-y-3" confirm={paid ? `Have you sent ${total} back to the buyer? Cancelling cannot be undone.` : "Cancel this order?"}><input type="hidden" name="order" value={o.id} /><input name="reason" required maxLength={300} placeholder="Reason, shown to the buyer" aria-label="Reason" className="field" /></Form></details>;
}
