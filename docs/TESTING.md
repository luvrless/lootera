# Testing

- `npm test` starts its own throwaway Postgres, so it can never reach a real database. A stand-in replaces Stripe.
- `npm run typecheck`
- `npm run build`

On a computer with little free memory, stop the dev server first and use `npx vitest run --maxWorkers=1`.

The tests cover accounts, two-factor, checkout, stock, delivery, refunds, chargebacks, payouts, permissions, support, assistant limits, founder setup and backup. They do not contact the real Stripe, Resend or DeepSeek.
