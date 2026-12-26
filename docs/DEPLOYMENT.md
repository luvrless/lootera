# Deployment

The setup in this repository is for Cloudflare: a small Worker (`cloudflare/worker.ts`) in front of one container (`Dockerfile`) that runs the Next.js server. It is live at lootera.shop.

Cloudflare Containers need the **Workers Paid plan**, and lootera.shop must be a zone in the same Cloudflare account.

## Cloudflare

1. In Cloudflare, open Workers & Pages, then the existing `lootera` Worker (it serves the holding page), and under Settings, Builds connect this repository. Choose the branch to deploy, leave the build command empty and use `npx wrangler deploy` as the deploy command. Cloudflare builds the container, so Docker is not needed on your computer. **The first deploy replaces the holding page on lootera.shop and www.**
2. If one of the subdomains already has an A, AAAA or CNAME record, remove it first. Cloudflare creates the records from `wrangler.jsonc`. Leave the MX and TXT records alone; they handle email.
3. Under Settings, Variables and Secrets, add these as secrets: `DATABASE_URL`, `SESSION_SECRET`, `DATA_ENCRYPTION_KEY`, `CRON_SECRET`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `RESEND_API_KEY`, `EMAIL_REPLY_TO`, `DEEPSEEK_API_KEY`. Generate new values; never reuse local ones.
4. Run `npm run db:migrate` against the production database. It is safe to rerun.
5. Deploy. The server restarts by itself when a secret changes later.
   If you ever deploy from your own computer with `--secrets-file`, move `.env.local` out of the folder first. Wrangler reads it and uses those local values instead of the ones in your file.
6. Create the founder account (below).
7. Check `/api/health`, then Admin, System. Every service should say its key is set.

The Worker calls `/api/cron` every 5 minutes. It confirms orders after the review period, frees expired checkouts, sends payouts and retries emails. This also keeps the container awake, so it is billed around the clock.

## Subdomains

Official pages each have their own address, such as `docs.lootera.shop` and `terms.lootera.shop`. The list is `SITES` in `src/lib/sites.ts`, and the same names must be in `wrangler.jsonc`; a test checks this. Old paths such as `/legal/terms` redirect. The shop, listings, cart, sign-in, account and admin stay on `lootera.shop`.

Locally, set `SITE_URL=http://lootera.localhost:3000` and open that address. Subdomains then work without any setup in Chrome, Edge and Firefox.

## Another host

Any host that runs Node works. Build with `npm run build`, start with `npm start`, set the variables in `.env.example`, point the domain and all subdomains at it, and call `GET /api/cron` every 5 minutes with the header `Authorization: Bearer <CRON_SECRET>`. The host must set `x-forwarded-for` itself and discard what visitors send. `SITE_URL` must also be set during the build. If you run the standalone output, start it with `HOSTNAME=0.0.0.0`; with `127.0.0.1` the subdomain pages fail behind an HTTPS proxy.

## Founder account

Set `FOUNDER_USERNAME`, `FOUNDER_EMAIL` and `FOUNDER_PASSWORD` (12 characters or more) for one run of `npm run bootstrap:founder`, then remove them. It is safe to rerun and never promotes an account that already exists unless you ask for it.

If you already signed up on the site, confirm your email there first. Then run the script once with `FOUNDER_PROMOTE=yes`, `FOUNDER_USERNAME` and `FOUNDER_EMAIL`. Both must match your account, and no password is needed.

The username is public, the email is not. Turn on two-factor straight after signing in.
