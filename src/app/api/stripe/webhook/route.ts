import { handleStripeEvent } from "@/server/orders";
import { stripe } from "@/server/stripe";
export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET; if (!secret) return new Response("Not configured", { status: 503 });
  const body = await req.text(), sig = req.headers.get("stripe-signature") ?? "";
  // Stripe signs events from connected accounts with a second secret. Both may be set, separated by a comma.
  let event;
  for (const s of secret.split(",")) try { event = await stripe().webhooks.constructEventAsync(body, sig, s.trim()); break; } catch { /* try the next one */ }
  if (!event) return new Response("Invalid signature", { status: 400 });
  // A 500 makes Stripe retry, which is what we want when the database is briefly unavailable.
  try { return Response.json({ result: await handleStripeEvent(event) }); } catch (e) { console.error("[webhook]", event.type, (e as Error).message); return new Response("Retry", { status: 500 }); }
}
