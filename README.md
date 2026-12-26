![Lootera](public/brand/banner.png)

# Lootera

A marketplace for digital goods from independent sellers. Buyers pay through Stripe, the money is held until the order is settled, and staff decide disputes.

Built with Next.js 16, React 19, Tailwind 4 and Postgres. Business rules live in `src/server`; pages and actions are thin.

## Run it locally

Needs Node 22 or newer. No other installs or accounts are needed.

1. `npm install`
2. Copy `.env.example` to `.env.local` and fill in `SITE_URL` (`http://lootera.localhost:3000`), `DATABASE_URL`, `SESSION_SECRET`, `DATA_ENCRYPTION_KEY` and `CRON_SECRET`.
3. `npm run db:local` starts a local Postgres. Leave it running.
4. `npm run db:migrate`
5. `npm run db:seed-demo` adds demo accounts and listings. It refuses any database that is not on this computer.
6. `npm run dev`, then open http://lootera.localhost:3000

Without a Resend key, emails are saved in `.outbox` instead of being sent. Without Stripe or DeepSeek keys, checkout and the assistant say they are switched off.

## More

- [Deployment](docs/DEPLOYMENT.md)
- [Integrations](docs/INTEGRATIONS.md)
- [Security](docs/SECURITY.md)
- [Backup and recovery](docs/BACKUP.md)
- [Testing](docs/TESTING.md)
- [Checklist](CHECKLIST.md)
