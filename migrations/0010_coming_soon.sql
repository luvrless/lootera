-- Until launch, everyone except the founder sees one coming-soon screen. Turn it off in Admin, Settings.
INSERT INTO platform_settings (key, value) VALUES ('coming_soon', 'true') ON CONFLICT (key) DO NOTHING;
INSERT INTO schema_migrations (name) VALUES ('0010_coming_soon');
