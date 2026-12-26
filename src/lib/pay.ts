/** Ways a buyer can pay a seller directly. Only payment links: no bank accounts or real names, so there is nothing private to show.
 *  Links are always built here from a checked name, never taken from the seller. */
export type PayKind = "paypal" | "revolut" | "wise";
export type PayMethod = { kind: PayKind; value: string };
export const PAY_LABEL: Record<PayKind, string> = { paypal: "PayPal", revolut: "Revolut", wise: "Wise" };
const HANDLE: Record<PayKind, { strip: RegExp; ok: RegExp; hint: string }> = {
  paypal: { strip: /^(https?:\/\/)?(www\.)?(paypal\.me\/|paypal\.com\/paypalme\/)/i, ok: /^[a-z0-9]{1,20}$/i, hint: "Enter your PayPal.me name, for example paypal.me/yourname." },
  revolut: { strip: /^(https?:\/\/)?(www\.)?revolut\.me\//i, ok: /^[a-z0-9]{3,30}$/i, hint: "Enter your Revolut name, for example revolut.me/yourname." },
  wise: { strip: /^(https?:\/\/)?(www\.)?wise\.com\/pay\/me\//i, ok: /^[a-z0-9]{3,40}$/i, hint: "Enter your Wise name, for example wise.com/pay/me/yourname." },
};
/** Returns the checked methods, or a message for the seller. */
export function parsePayMethods(i: Record<PayKind, string>): PayMethod[] | string {
  const out: PayMethod[] = [];
  for (const kind of ["paypal", "revolut", "wise"] as const) {
    if (!i[kind].trim()) continue;
    const v = i[kind].trim().replace(HANDLE[kind].strip, "").replace(/^@/, "").replace(/\/$/, "");
    if (!HANDLE[kind].ok.test(v) || /^[a-z]{2}\d{2}[a-z0-9]{11,30}$/i.test(v)) return HANDLE[kind].hint;
    out.push({ kind, value: v });
  }
  return out;
}
export const payLink = (m: PayMethod, cents: number, currency: string) =>
  m.kind === "paypal" ? `https://www.paypal.com/paypalme/${m.value}/${(cents / 100).toFixed(2)}${currency}` : m.kind === "revolut" ? `https://revolut.me/${m.value}` : `https://wise.com/pay/me/${m.value}`;
