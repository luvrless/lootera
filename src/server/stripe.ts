import Stripe from "stripe";
import { UserError } from "./db";
const g = globalThis as unknown as { __stripe?: Stripe };
/** Both are needed: without the webhook secret a buyer could pay and never receive the order. */
export const paymentsReady = () => !!g.__stripe || (!!process.env.STRIPE_SECRET_KEY && !!process.env.STRIPE_WEBHOOK_SECRET);
/** The Stripe account also serves other websites. Everything created here carries this mark, and events without it are ignored. */
export const APP = "lootera";
export function stripe(): Stripe {
  if (g.__stripe) return g.__stripe;
  const k = process.env.STRIPE_SECRET_KEY;
  if (!k || !paymentsReady()) throw new UserError("Payments are not switched on yet. Nothing was charged.");
  return (g.__stripe = new Stripe(k, { maxNetworkRetries: 2, timeout: 20_000, appInfo: { name: "Lootera" } }));
}
/** Tests swap in a fake client; nothing else may call this. */
export function setStripeForTests(s: unknown) {
  if (process.env.NODE_ENV === "production") throw new Error("Not available in production");
  g.__stripe = s as Stripe;
}
