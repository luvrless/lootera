import Stripe from "stripe";
import { UserError } from "./db";
const g = globalThis as unknown as { __stripe?: Stripe };
export const paymentsReady = () => !!g.__stripe || !!process.env.STRIPE_SECRET_KEY;
export function stripe(): Stripe {
  if (g.__stripe) return g.__stripe;
  const k = process.env.STRIPE_SECRET_KEY;
  if (!k) throw new UserError("Payments are not switched on yet. Nothing was charged.");
  return (g.__stripe = new Stripe(k, { maxNetworkRetries: 2, timeout: 20_000, appInfo: { name: "Lootera" } }));
}
/** Tests swap in a fake client; nothing else may call this. */
export function setStripeForTests(s: unknown) {
  if (process.env.NODE_ENV === "production") throw new Error("Not available in production");
  g.__stripe = s as Stripe;
}
