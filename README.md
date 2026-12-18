# Lootera
Digital goods marketplace (lootera.shop). Phase 1 foundation: schema, identity primitives, founder bootstrap.
- `migrations/` SQL migrations (Neon primary)
- `scripts/bootstrap-founder.ts` idempotent founder provisioning from env vars
- Secrets: see `.env.example`; never commit real values.
Run `npm test` and `npm run typecheck`.
