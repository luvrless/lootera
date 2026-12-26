import { settings } from "./settings";
import { paymentsReady } from "./stripe";
/** stripe: Lootera takes and holds the payment. direct: the buyer pays the seller. closed: nobody can check out. */
export type PayMode = "stripe" | "direct" | "closed";
export const payMode = async (): Promise<PayMode> => (paymentsReady() ? "stripe" : (await settings()).direct_payments ? "direct" : "closed");
