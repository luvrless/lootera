import { handleStripeEvent } from "@/server/orders";
import { stripe } from "@/server/stripe";
export async function POST(req: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET; if (!secret) return new Response("Not configured", { status: 503 });
  let event;
  try { event = await stripe().webhooks.constructEventAsync(await req.text(), req.headers.get("stripe-signature") ?? "", secret); } catch { return new Response("Invalid signature", { status: 400 }); }
  // A 500 makes Stripe retry, which is what we want when the database is briefly unavailable.
  try { return Response.json({ result: await handleStripeEvent(event) }); } catch (e) { console.error("[webhook]", event.type, (e as Error).message); return new Response("Retry", { status: 500 }); }
}
