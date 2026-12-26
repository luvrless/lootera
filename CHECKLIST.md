# Lootera checklist

Ticked means built and tested on a local database. "Browser" means it was also used or viewed in a real browser.

## Built and tested
- [x] Accounts: sign-up rules, email codes, password reset, email change, sessions, lockout, deletion
- [x] Two-factor with single-use recovery codes
- [x] Categories, listings, stock, search and filters (browser, desktop and phone)
- [x] Seller applications and seller tools (browser)
- [x] Cart with quantities (browser)
- [x] Checkout, delivery, confirmation, refunds, chargebacks and payouts, with a stand-in for Stripe
- [x] 20% service fee paid by the buyer, append-only ledger
- [x] Disputes, reviews, reports, order chat and seller reply bot
- [x] Support tickets and the assistant's access limits, with a stand-in for DeepSeek
- [x] Admin panel: every page loads, giving a role works and is logged (browser)
- [x] Staff cannot moderate their own listings or decide their own disputes
- [x] Founder setup script and verified backup script
- [x] Real game and app logos, clear buttons, no sideways overflow on phones (browser)
- [x] Official pages on their own subdomains, with one sign-in across them (browser)
- [x] A share image for every page, category, listing, seller and guide
- [x] Cloudflare setup passes a dry run (the container image itself has not been built)
- [x] Production build

## Not verified or not done
- [ ] A real Stripe payment, refund and payout in test mode
- [ ] A real email through Resend (domain needs its DNS records)
- [ ] A real answer from DeepSeek
- [ ] Founder account on the live database
- [ ] Supabase backup project and a scheduled backup
- [ ] Cloudflare deployment, domain and scheduled jobs
- [ ] Stripe approval for the product categories
- [ ] Legal review of the policies
- [ ] Product variations, video attachments, object storage for uploads
