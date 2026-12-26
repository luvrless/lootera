-- Lootera 0004: staff roles, storefront detail, carts, checkouts, delivery, chat, support, AI, files, email log.
-- Additive only: nothing from 0001-0003 is dropped except constraints that are replaced below.

-- Staff roles -------------------------------------------------------------
CREATE TABLE staff_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key citext NOT NULL UNIQUE CHECK (key ~ '^[a-z0-9-]{2,40}$'),
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  permissions text[] NOT NULL DEFAULT '{}',
  color text NOT NULL DEFAULT '#8fcaf0' CHECK (color ~ '^#[0-9a-fA-F]{6}$'),
  created_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO staff_roles (key, name, description, permissions, color) VALUES
 ('administrator','Administrator','Runs the platform day to day.', ARRAY['overview','users.view','users.moderate','sellers.review','listings.moderate','categories.manage','orders.view','disputes.resolve','finance.view','finance.refund','support.manage','reports.manage','ai.manage','audit.view','settings.manage','system.view'],'#f0a8b8'),
 ('manager','Manager','Oversees sellers, orders and support.', ARRAY['overview','users.view','users.moderate','sellers.review','listings.moderate','categories.manage','orders.view','disputes.resolve','finance.view','support.manage','reports.manage','ai.manage'],'#e8c07a'),
 ('senior-moderator','Senior Moderator','Moderation plus dispute decisions.', ARRAY['overview','users.view','users.moderate','listings.moderate','orders.view','disputes.resolve','reports.manage'],'#9ed8b4'),
 ('moderator','Moderator','Handles reports and listings.', ARRAY['overview','users.view','listings.moderate','reports.manage'],'#8fcaf0'),
 ('support','Support Agent','Answers tickets and joins AI chats.', ARRAY['overview','users.view','orders.view','support.manage','ai.manage'],'#b9b4f0'),
 ('verification','Verification Reviewer','Reviews seller applications.', ARRAY['overview','users.view','sellers.review'],'#d9b8e8'),
 ('finance','Finance Staff','Payments, refunds and exports.', ARRAY['overview','orders.view','finance.view','finance.refund'],'#c8d48a');

ALTER TABLE users
  ADD COLUMN staff_role_id uuid REFERENCES staff_roles(id) ON DELETE SET NULL,
  ADD COLUMN bio text NOT NULL DEFAULT '' CHECK (char_length(bio) <= 600),
  ADD COLUMN avatar_file uuid,
  ADD COLUMN banner_file uuid,
  ADD COLUMN notify jsonb NOT NULL DEFAULT '{"messages":true,"orders":true,"reviews":true}',
  ADD COLUMN can_message boolean NOT NULL DEFAULT true,
  ADD COLUMN status_reason text,
  ADD COLUMN failed_logins int NOT NULL DEFAULT 0,
  ADD COLUMN locked_until timestamptz,
  ADD COLUMN last_login_at timestamptz;

CREATE TABLE login_events (
  id bigserial PRIMARY KEY, user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  success boolean NOT NULL, reason text, ip inet, user_agent text, device_hash text,
  created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX login_events_user ON login_events (user_id, created_at DESC);
CREATE TABLE rate_limits (key text PRIMARY KEY, hits int NOT NULL, resets_at timestamptz NOT NULL);
CREATE TABLE agreement_acceptances (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, agreement text NOT NULL, version text NOT NULL,
  ip inet, accepted_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (user_id, agreement, version));
ALTER TABLE email_codes DROP CONSTRAINT email_codes_purpose_check;
ALTER TABLE email_codes ADD CONSTRAINT email_codes_purpose_check CHECK (purpose IN
  ('verify_email','reset_password','change_email','change_email_new','change_password','2fa','delete_account'));

-- Files: small, re-encoded, access controlled. bytes live here until an object store is configured. ---
CREATE TABLE files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid REFERENCES users(id) ON DELETE SET NULL,
  scope text NOT NULL CHECK (scope IN ('public','conversation','dispute','ticket')),
  scope_id text, mime text NOT NULL, size int NOT NULL CHECK (size > 0 AND size <= 4194304),
  bytes bytea NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX files_scope ON files (scope, scope_id);
ALTER TABLE users ADD FOREIGN KEY (avatar_file) REFERENCES files(id) ON DELETE SET NULL,
                  ADD FOREIGN KEY (banner_file) REFERENCES files(id) ON DELETE SET NULL;

-- Catalog -------------------------------------------------------------------
ALTER TABLE categories
  ADD COLUMN kind text NOT NULL DEFAULT 'type' CHECK (kind IN ('game','type','group')),
  ADD COLUMN description text NOT NULL DEFAULT '',
  ADD COLUMN hue int NOT NULL DEFAULT 205 CHECK (hue BETWEEN 0 AND 360),
  ADD COLUMN glyph text NOT NULL DEFAULT 'cube',
  ADD COLUMN rules text NOT NULL DEFAULT '',
  ADD COLUMN listing_allowed boolean NOT NULL DEFAULT true,
  ADD COLUMN image_file uuid REFERENCES files(id) ON DELETE SET NULL,
  ADD COLUMN seo_title text, ADD COLUMN seo_description text;
CREATE INDEX categories_parent ON categories (parent_id, sort_order);

CREATE TYPE delivery_kind AS ENUM ('manual','instant');
ALTER TABLE listings
  ADD COLUMN delivery delivery_kind NOT NULL DEFAULT 'manual',
  ADD COLUMN delivery_minutes int NOT NULL DEFAULT 60 CHECK (delivery_minutes BETWEEN 0 AND 20160),
  ADD COLUMN instructions text NOT NULL DEFAULT '',
  ADD COLUMN attributes jsonb NOT NULL DEFAULT '{}',
  ADD COLUMN views int NOT NULL DEFAULT 0,
  ADD COLUMN sold_count int NOT NULL DEFAULT 0,
  ADD COLUMN featured boolean NOT NULL DEFAULT false,
  ADD COLUMN flagged_reason text,
  ADD COLUMN is_demo boolean NOT NULL DEFAULT false;
ALTER TABLE listings ALTER COLUMN currency SET DEFAULT 'EUR';
CREATE INDEX listings_seller ON listings (seller_id, status);
CREATE INDEX listings_recent ON listings (created_at DESC) WHERE status = 'active';
CREATE TABLE listing_images (
  listing_id uuid NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  file_id uuid NOT NULL REFERENCES files(id) ON DELETE CASCADE,
  position int NOT NULL CHECK (position BETWEEN 0 AND 5), PRIMARY KEY (listing_id, position));
CREATE TABLE listing_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), phrase citext NOT NULL UNIQUE,
  action text NOT NULL DEFAULT 'block' CHECK (action IN ('block','flag')), created_at timestamptz NOT NULL DEFAULT now());
INSERT INTO listing_rules (phrase, action) VALUES ('stolen','block'),('hacked account','block'),('cracked','block'),('carding','block'),('fullz','block'),('exploit','flag'),('unverified','flag');

-- Sellers ---------------------------------------------------------------------
ALTER TABLE seller_profiles
  ADD COLUMN tagline text NOT NULL DEFAULT '',
  ADD COLUMN badges text[] NOT NULL DEFAULT '{}',
  ADD COLUMN stripe_requirements jsonb NOT NULL DEFAULT '[]',
  ADD COLUMN approved_at timestamptz;
CREATE TABLE seller_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  legal_name_enc text NOT NULL, birth_date_enc text NOT NULL, country char(2) NOT NULL,
  guardian_required boolean NOT NULL DEFAULT false, guardian_contact_enc text,
  experience text NOT NULL, products text NOT NULL, intro text NOT NULL, extra text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','under_review','info_required','approved','rejected')),
  staff_message text, internal_note text, applicant_reply text, reviewed_by uuid REFERENCES users(id), reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE UNIQUE INDEX one_open_application ON seller_applications (user_id) WHERE status IN ('pending','under_review','info_required');

-- Cart, checkout, orders -----------------------------------------------------
CREATE TABLE cart_items (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, listing_id uuid NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  quantity int NOT NULL CHECK (quantity BETWEEN 1 AND 999), added_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (user_id, listing_id));
CREATE TABLE checkouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), buyer_id uuid NOT NULL REFERENCES users(id),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','paid','expired','failed')),
  total_cents int NOT NULL CHECK (total_cents > 0), currency char(3) NOT NULL,
  idempotency_key text NOT NULL, stripe_session_id text UNIQUE, stripe_payment_intent_id text UNIQUE, stripe_charge_id text,
  expires_at timestamptz NOT NULL, paid_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE (buyer_id, idempotency_key));
CREATE INDEX checkouts_open ON checkouts (expires_at) WHERE status = 'open';
CREATE SEQUENCE order_number_seq START 10482;
ALTER TABLE orders
  ADD COLUMN number bigint NOT NULL DEFAULT nextval('order_number_seq') UNIQUE,
  ADD COLUMN checkout_id uuid REFERENCES checkouts(id),
  ADD COLUMN snapshot jsonb NOT NULL DEFAULT '{}',
  ADD COLUMN delivery_enc text,
  ADD COLUMN refunded_cents int NOT NULL DEFAULT 0 CHECK (refunded_cents >= 0),
  ADD COLUMN paid_at timestamptz,
  ADD COLUMN deliver_by timestamptz,
  ADD COLUMN release_state text NOT NULL DEFAULT 'none' CHECK (release_state IN ('none','held','eligible','transferring','transferred','failed','refunded')),
  ADD COLUMN stripe_transfer_id text UNIQUE,
  ADD COLUMN release_error text,
  ADD COLUMN seller_refunded_cents int NOT NULL DEFAULT 0 CHECK (seller_refunded_cents >= 0);
CREATE INDEX orders_autoconfirm ON orders (confirm_by) WHERE status = 'delivered';
CREATE INDEX orders_release ON orders (release_state) WHERE release_state IN ('eligible','failed','transferring');
CREATE INDEX orders_checkout ON orders (checkout_id);
ALTER TABLE payments DROP CONSTRAINT payments_stripe_payment_intent_id_key;
ALTER TABLE payments ADD CONSTRAINT payments_order_intent UNIQUE (order_id, stripe_payment_intent_id);
CREATE TABLE stock_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), listing_id uuid NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  payload_enc text NOT NULL, order_id uuid REFERENCES orders(id), delivered_at timestamptz, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX stock_available ON stock_items (listing_id, created_at) WHERE order_id IS NULL;
CREATE TABLE refunds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), order_id uuid NOT NULL REFERENCES orders(id), amount_cents int NOT NULL CHECK (amount_cents > 0),
  reason text NOT NULL, status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','succeeded','failed')),
  stripe_refund_id text UNIQUE, created_by uuid REFERENCES users(id), error text, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE donations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid REFERENCES users(id), amount_cents int NOT NULL CHECK (amount_cents >= 100), currency char(3) NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','paid','expired')), stripe_session_id text UNIQUE, stripe_payment_intent_id text, created_at timestamptz NOT NULL DEFAULT now(), paid_at timestamptz);
ALTER TYPE ledger_account ADD VALUE IF NOT EXISTS 'processing_cost';
ALTER TYPE ledger_account ADD VALUE IF NOT EXISTS 'chargeback';
ALTER TYPE ledger_account ADD VALUE IF NOT EXISTS 'transfer';
ALTER TYPE ledger_account ADD VALUE IF NOT EXISTS 'donation';
ALTER TYPE ledger_account ADD VALUE IF NOT EXISTS 'adjustment';

ALTER TABLE disputes DROP CONSTRAINT disputes_status_check;
ALTER TABLE disputes ADD CONSTRAINT disputes_status_check CHECK (status IN ('open','waiting_seller','waiting_buyer','under_review','resolved_buyer','resolved_seller','resolved_split'));
ALTER TABLE disputes ADD COLUMN category text NOT NULL DEFAULT 'other', ADD COLUMN assigned_to uuid REFERENCES users(id);
CREATE TABLE dispute_entries (
  id bigserial PRIMARY KEY, dispute_id uuid NOT NULL REFERENCES disputes(id) ON DELETE CASCADE, author_id uuid NOT NULL REFERENCES users(id),
  body text NOT NULL, file_id uuid REFERENCES files(id), staff_only boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now());

ALTER TABLE reviews ADD COLUMN reply text, ADD COLUMN replied_at timestamptz, ADD COLUMN hidden boolean NOT NULL DEFAULT false;
CREATE INDEX reviews_seller ON reviews (seller_id, created_at DESC);

-- Messaging ---------------------------------------------------------------------
ALTER TABLE messages DROP CONSTRAINT messages_body_check;              -- body is ciphertext from here on
ALTER TABLE messages ADD COLUMN kind text NOT NULL DEFAULT 'user' CHECK (kind IN ('user','bot','system')), ADD COLUMN file_id uuid REFERENCES files(id);
ALTER TABLE conversations ADD COLUMN last_message_at timestamptz NOT NULL DEFAULT now(), ADD COLUMN bot_state jsonb NOT NULL DEFAULT '{}';
CREATE TABLE conversation_reads (conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE, user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  last_read_id bigint NOT NULL DEFAULT 0, typing_until timestamptz, PRIMARY KEY (conversation_id, user_id));
CREATE TABLE user_blocks (user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, blocked_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (user_id, blocked_id));
CREATE TABLE seller_bots (seller_id uuid PRIMARY KEY REFERENCES seller_profiles(user_id) ON DELETE CASCADE, enabled boolean NOT NULL DEFAULT false, rules jsonb NOT NULL DEFAULT '[]', updated_at timestamptz NOT NULL DEFAULT now());

CREATE TABLE notifications (id bigserial PRIMARY KEY, user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind text NOT NULL, title text NOT NULL, body text NOT NULL DEFAULT '', href text, read_at timestamptz, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX notifications_user ON notifications (user_id, id DESC);

CREATE TABLE reports (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), reporter_id uuid NOT NULL REFERENCES users(id), target_type text NOT NULL CHECK (target_type IN ('listing','user','review','message')), target_id text NOT NULL,
  category text NOT NULL, description text NOT NULL, status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','reviewing','resolved','dismissed')), assigned_to uuid REFERENCES users(id), resolution text, created_at timestamptz NOT NULL DEFAULT now(), resolved_at timestamptz);
CREATE INDEX reports_open ON reports (created_at) WHERE status IN ('open','reviewing');
CREATE TABLE staff_notes (id bigserial PRIMARY KEY, user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, author_id uuid NOT NULL REFERENCES users(id), kind text NOT NULL DEFAULT 'note' CHECK (kind IN ('note','warning')), body text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());

-- Support ------------------------------------------------------------------------
CREATE SEQUENCE ticket_number_seq START 2041;
CREATE TABLE support_tickets (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), number bigint NOT NULL DEFAULT nextval('ticket_number_seq') UNIQUE, token text NOT NULL UNIQUE, user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject text NOT NULL, category text NOT NULL, priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low','normal','high','urgent')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','awaiting_response','in_progress','escalated','resolved','closed')), assigned_to uuid REFERENCES users(id), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), closed_at timestamptz);
CREATE TABLE support_messages (id bigserial PRIMARY KEY, ticket_id uuid NOT NULL REFERENCES support_tickets(id) ON DELETE CASCADE, author_id uuid NOT NULL REFERENCES users(id), staff boolean NOT NULL DEFAULT false, internal boolean NOT NULL DEFAULT false, body_enc text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());

-- AI ---------------------------------------------------------------------------------
CREATE TABLE ai_conversations (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, title text NOT NULL DEFAULT 'New conversation', scope text NOT NULL DEFAULT 'member' CHECK (scope IN ('member','founder')),
  mode text NOT NULL DEFAULT 'ai' CHECK (mode IN ('ai','paused','staff','closed')), staff_id uuid REFERENCES users(id), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE ai_messages (id bigserial PRIMARY KEY, conversation_id uuid NOT NULL REFERENCES ai_conversations(id) ON DELETE CASCADE, role text NOT NULL CHECK (role IN ('user','assistant','staff','system')), author_id uuid REFERENCES users(id), body_enc text NOT NULL, tokens int NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE ai_knowledge (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), slug citext NOT NULL UNIQUE, title text NOT NULL, body text NOT NULL, audience text NOT NULL DEFAULT 'public' CHECK (audience IN ('public','seller','staff')), published boolean NOT NULL DEFAULT true, updated_by uuid REFERENCES users(id), updated_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX ai_knowledge_search ON ai_knowledge USING gin (to_tsvector('english', title || ' ' || body));

-- Email log. html_enc is wiped once the provider accepts the message. ------------------
CREATE TABLE email_log (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid REFERENCES users(id) ON DELETE SET NULL, template text NOT NULL, to_hash text NOT NULL, dedupe_key text UNIQUE, payload_enc text,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sent','failed','dev')), attempts int NOT NULL DEFAULT 0, provider_id text, error text, next_attempt_at timestamptz NOT NULL DEFAULT now(), created_at timestamptz NOT NULL DEFAULT now(), sent_at timestamptz);
CREATE INDEX email_log_queue ON email_log (next_attempt_at) WHERE status = 'queued';

INSERT INTO platform_settings (key, value) VALUES
 ('platform_name','"Lootera"'),('currency','"EUR"'),('min_seller_age','16'),('checkout_expiry_minutes','35'),
 ('signups_open','true'),('ai_enabled','true'),('ai_model','"deepseek-flash"'),('announcement','""'),
 ('release_delay_hours','0') ON CONFLICT (key) DO NOTHING;
INSERT INTO schema_migrations (name) VALUES ('0004_platform');
