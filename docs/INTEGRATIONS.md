# Integrations

## Stripe

Uses Checkout, and Connect with separate charges and transfers. The platform receives the payment and sends the seller's share after the order is settled. This is a delayed transfer, not a licensed escrow service, and should not be advertised as escrow.

1. Finish the Stripe business profile and switch on Connect.
2. Ask Stripe in writing whether your categories are allowed, above all game accounts, virtual currency and boosting. Close any that are not in Admin, Categories.
3. Set `STRIPE_SECRET_KEY`.
4. Add a webhook to `https://<domain>/api/stripe/webhook` for: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`, `charge.dispute.created`, `charge.dispute.closed`, and `account.updated` from connected accounts. Set `STRIPE_WEBHOOK_SECRET`.
5. Go through a purchase, refund and payout in test mode before using live keys.

## Resend

1. Add the DNS records that Resend shows for the domain, plus a DMARC record, and wait until it says verified. Skip the optional tracking record (`rsend`); see SECURITY.md.
2. Set `RESEND_API_KEY` and `EMAIL_FROM`.

Delivery emails link to the order page. They never contain the delivered code itself.

## DeepSeek

Set `DEEPSEEK_API_KEY`. The key stays on the server. Tools run with the member's own permissions, and the assistant cannot refund, pay out, delete accounts or decide disputes. Change the model in Admin, Settings.
