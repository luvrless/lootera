# Backup and recovery

`npm run db:backup` copies the main database (`DATABASE_URL`) to a second one (`DATABASE_URL_BACKUP`, intended for Supabase) and checks each table by hash. It refuses to copy a database onto itself or over newer data. Sessions, rate limits and email codes are left out. Row security is on in the copy and its public API roles have no access.

Run it at least daily from a scheduler. Keep `DATA_ENCRYPTION_KEY` somewhere other than the two databases: without it the encrypted parts of a backup cannot be read.

## Switching to the backup

This is manual on purpose, so two databases never take orders at once.

1. Turn on maintenance mode, or stop the app if the main database is down.
2. Point `DATABASE_URL` at the backup and run `npm run db:migrate`.
3. Restart and check `/api/health`. Everyone has to sign in again.
4. Compare orders and payments made since the last backup with the Stripe dashboard before reopening.
