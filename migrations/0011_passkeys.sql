-- Passkeys. Only the public key is stored, the private one never leaves the member's device.
CREATE TABLE passkeys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  credential_id text NOT NULL UNIQUE,
  public_key bytea NOT NULL,
  counter bigint NOT NULL DEFAULT 0,
  transports text[] NOT NULL DEFAULT '{}',
  name text NOT NULL CHECK (length(name) BETWEEN 1 AND 60),
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz
);
CREATE INDEX passkeys_user ON passkeys (user_id);
-- Each request to create or use a passkey works once and for five minutes.
CREATE TABLE passkey_challenges (
  hash text PRIMARY KEY,
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,   -- set when adding, empty when signing in
  expires_at timestamptz NOT NULL
);
INSERT INTO schema_migrations (name) VALUES ('0011_passkeys');
