-- Until card payments are approved, buyers can pay a seller directly. Lootera never holds or sees that money.
ALTER TABLE seller_profiles ADD COLUMN pay_methods_enc text;
ALTER TABLE checkouts DROP CONSTRAINT checkouts_status_check;
ALTER TABLE checkouts ADD CONSTRAINT checkouts_status_check CHECK (status IN ('open','paid','expired','failed','direct'));
ALTER TABLE orders
  ADD COLUMN pay_via text NOT NULL DEFAULT 'stripe' CHECK (pay_via IN ('stripe','direct')),
  ADD COLUMN pay_to_enc text,
  ADD COLUMN pay_by timestamptz,
  ADD COLUMN buyer_paid_at timestamptz,
  ADD COLUMN buyer_paid_with text,
  ADD COLUMN pay_rejected_at timestamptz;
CREATE INDEX orders_direct_open ON orders (pay_by) WHERE pay_via = 'direct' AND status = 'pending_payment';
INSERT INTO platform_settings (key, value) VALUES ('direct_payments', 'true') ON CONFLICT (key) DO NOTHING;
INSERT INTO schema_migrations (name) VALUES ('0008_direct_payments');
