# Integrations

## Stripe

Uses Checkout, and Connect with separate charges and transfers. The platform receives the payment and sends the seller's share after the order is settled. This is a delayed transfer, not a licensed escrow service, and should not be advertised as escrow.

1. Finish the Stripe business profile and switch on Connect.
2. Ask Stripe in writing whether your categories are allowed, above all game accounts, virtual currency and boosting. Close any that are not in Admin, Categories.
3. Set `STRIPE_SECRET_KEY`.
4. Add a webhook to `https://<domain>/api/stripe/webhook` for: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`, `charge.dispute.created`, `charge.dispute.closed`. Set `STRIPE_WEBHOOK_SECRET`. Optional: a second webhook for `account.updated` from connected accounts; put both secrets in the same value, separated by a comma. Without it, a seller's status updates when they open Payouts.
5. Payments stay closed until both values are set. The Stripe account may be shared with other websites: Lootera marks its payments with `app: lootera` and ignores the rest.
6. Go through a purchase, refund and payout in test mode before using live keys.

## Resend

1. Add the DNS records that Resend shows for the domain, plus a DMARC record, and wait until it says verified. Skip the optional tracking record (`rsend`); see SECURITY.md.
2. Set `RESEND_API_KEY` and `EMAIL_FROM`.

Delivery emails link to the order page. They never contain the delivered code itself.

## DeepSeek

Set `DEEPSEEK_API_KEY`. The key stays on the server. Tools run with the member's own permissions, and the assistant cannot refund, pay out, delete accounts or decide disputes. Change the model in Admin, Settings.

## Direct payments (used while Stripe is not connected)

- Active when Stripe is not set up and Admin, Settings, "Buyers can pay sellers directly" is on. It ends by itself once both Stripe secrets are set.
- Sellers add a PayPal, Revolut or Wise payment name under Payouts. It is stored encrypted. Bank accounts and real names are never collected.
- The buyer pays through the checkout window. `/api/pay/<order>/<method>` checks that the visitor is the buyer of that unpaid order, then redirects, so the payment name is not in any page.
- The buyer marks the order as paid, the seller confirms the money arrived, and only then is anything delivered.
- Lootera takes no fee, holds no money and cannot refund these orders. They create no ledger entries, transfers or Stripe refunds.
