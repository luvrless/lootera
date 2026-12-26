# Security

- The session cookie is sent to every lootera.shop subdomain so that one sign-in covers all of them. Never point a subdomain at a third party, including the optional Resend tracking record (`rsend`): it would receive the cookies of signed-in members.
- Passwords use Argon2id. Session tokens and recovery codes are stored only as hashes. Authenticator secrets are encrypted.
- Every page, action and API route checks access on the server. Hidden buttons are never the only protection.
- Staff permissions belong to roles. Only the founder can create or give roles. Sensitive actions ask for the password again.
- Staff cannot decide a dispute, refund an order or moderate a listing they are part of.
- The audit log and the money ledger only accept new rows. The database rejects changes and deletions.
- Deliveries, chats, tickets and stock are encrypted in the database. The server can read them, so this is not end-to-end encryption, and staff can read an order's chat during a dispute.
- Uploads are checked by content, re-encoded and served only to people allowed to see them.
- Stripe webhooks are verified by signature and each event is handled once.
- Pages send a strict content security policy and cannot be framed.

## If a key leaks

Replace it at the provider, update the host, then restart. Replacing `SESSION_SECRET` signs everyone out. Do not replace `DATA_ENCRYPTION_KEY` without re-encrypting the data first, or existing deliveries and chats become unreadable.
