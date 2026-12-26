# Deployment

Any host that runs a Node server works. The app has not been deployed yet.

Vercel's Hobby plan is for non-commercial use and limits scheduled jobs to once a day, so Lootera needs a paid plan there or another host.

1. Create the service from this repository. Build with `npm run build`, start with `npm start`.
2. Set the variables in `.env.example` in the host's secret manager. Generate new values; never reuse local ones.
3. Run `npm run db:migrate` against the production database. It is safe to rerun.
4. Call `GET /api/cron` every 5 minutes with the header `Authorization: Bearer <CRON_SECRET>`. It confirms orders after the review period, frees expired checkouts, sends payouts and retries emails.
5. Point the domain at the host and set `SITE_URL` to the exact public address.
6. Create the founder account (below).
7. Check `/api/health`, then Admin, System. Every service should say its key is set.

## Founder account

Set `FOUNDER_USERNAME`, `FOUNDER_EMAIL` and `FOUNDER_PASSWORD` (12 characters or more) for one run of `npm run bootstrap:founder`, then remove them. It is safe to rerun and never promotes an account that already exists. The username is public, the email is not. Turn on two-factor straight after signing in.
