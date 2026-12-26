INSERT INTO categories (slug, name, parent_id, kind, hue, glyph, sort_order, active, listing_allowed, rules)
SELECT 'discord-accounts', 'Accounts', id, 'type', hue, glyph, 3, true, true,
  'Only sell an account that is yours. No stolen, hacked or bulk-made accounts. Confirm that the game or service terms allow this sale before listing.'
FROM categories WHERE slug = 'discord' ON CONFLICT (slug) DO NOTHING;
UPDATE categories SET description = 'Server setups, design, accounts and Discord services.' WHERE slug = 'discord' AND description = 'Server setups, design and Discord services.';
INSERT INTO schema_migrations (name) VALUES ('0009_discord_accounts');
