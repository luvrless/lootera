-- Lootera 0007: categories show the logo of their game or app, and a standard icon where there is none.
UPDATE categories c SET glyph = m.glyph FROM (VALUES
 ('roblox','roblox'),('fortnite','fortnite'),('minecraft','minecraft'),('valorant','valorant'),('steam','steam'),('gta','rockstar'),
 ('league-of-legends','leagueoflegends'),('discord','discord'),('gift-cards-hub','gift'),('subscriptions','repeat'),
 ('software-licenses','key'),('digital-services','headset'),('other-games','gamepad')) AS m(slug, glyph)
 WHERE c.slug = m.slug::citext OR c.parent_id = (SELECT id FROM categories p WHERE p.slug = m.slug::citext);
UPDATE categories SET glyph = 'gamepad' WHERE glyph IN ('tilt','chevron','blocks','shard','rings','road','rune','wave','card','loop','spark','cube');
ALTER TABLE categories ALTER COLUMN glyph SET DEFAULT 'gamepad';
INSERT INTO schema_migrations (name) VALUES ('0007_brand_icons');
