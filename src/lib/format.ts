export const money = (cents: number, currency = "EUR") =>
  new Intl.NumberFormat("en-IE", { style: "currency", currency }).format(cents / 100);
export const num = (n: number) => new Intl.NumberFormat("en-IE").format(n);
export const day = (d: Date | string) => new Intl.DateTimeFormat("en-IE", { day: "numeric", month: "short", year: "numeric" }).format(new Date(d));
export const dateTime = (d: Date | string) =>
  new Intl.DateTimeFormat("en-IE", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }).format(new Date(d)) + " UTC";
export function ago(d: Date | string) {
  const s = Math.max(0, (Date.now() - new Date(d).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 30) return `${Math.floor(s / 86400)} d ago`;
  return day(d);
}
export function minutesLabel(m: number) {
  if (m <= 0) return "Instant";
  if (m < 60) return `${m} min`;
  if (m < 1440) return `${Math.round(m / 60)} h`;
  return `${Math.round(m / 1440)} d`;
}
export const ORDER_LABEL: Record<string, string> = {
  pending_payment: "Awaiting payment", paid: "Awaiting delivery", delivered: "Delivered", completed: "Completed",
  disputed: "Disputed", refunded: "Refunded", cancelled: "Cancelled",
};
export const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
