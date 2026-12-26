-- Lootera 0005: game catalogue. Every row is editable in /admin/categories.
UPDATE categories SET kind='type', active=false, listing_allowed=false WHERE kind='type';
WITH g(slug,name,ord,hue,glyph,description) AS (VALUES
 ('roblox','Roblox',1,8,'tilt','Limiteds, game items and currency across Roblox experiences.'),
 ('fortnite','Fortnite',2,268,'chevron','Skins, V-Bucks and Battle Royale extras.'),
 ('minecraft','Minecraft',3,128,'blocks','Ranks, coins and server items.'),
 ('valorant','Valorant',4,350,'shard','Points, skins and agents.'),
 ('steam','Steam',5,212,'rings','Items, wallet cards and library goods.'),
 ('gta','GTA',6,38,'road','Currency, vehicles and items for Los Santos.'),
 ('league-of-legends','League of Legends',7,186,'rune','RP, skins and more from the Rift.'),
 ('discord','Discord',8,236,'wave','Server setups, design and Discord services.'),
 ('gift-cards-hub','Gift Cards',9,322,'card','Prepaid codes, delivered digitally.'),
 ('subscriptions','Subscriptions',10,162,'loop','Digital memberships and time cards.'),
 ('software-licenses','Software',11,200,'key','License keys for tools and apps.'),
 ('digital-services','Services',12,54,'spark','Coaching, custom work and digital help.'),
 ('other-games','Other Games',13,290,'cube','Everything that does not have its own shelf yet.'))
INSERT INTO categories (slug,name,sort_order,hue,glyph,description,kind,listing_allowed) SELECT slug,name,ord,hue,glyph,description,'game',false FROM g;
WITH c(parent,slug,name,ord) AS (VALUES
 ('roblox','robux','Robux',1),('roblox','roblox-accounts','Accounts',2),('roblox','roblox-limiteds','Limited Items',3),('roblox','roblox-items','Game Items',4),('roblox','roblox-currency','Game Currency',5),('roblox','roblox-services','Game Services',6),
 ('fortnite','fortnite-accounts','Accounts',1),('fortnite','fortnite-skins','Skins',2),('fortnite','v-bucks','V-Bucks',3),('fortnite','fortnite-other','Other Items',4),
 ('minecraft','minecraft-accounts','Accounts',1),('minecraft','minecraft-ranks','Ranks',2),('minecraft','minecraft-coins','Coins',3),('minecraft','minecraft-items','Server Items',4),
 ('valorant','valorant-accounts','Accounts',1),('valorant','valorant-points','Points',2),('valorant','valorant-skins','Skins',3),('valorant','valorant-other','Other Items',4),
 ('steam','steam-accounts','Accounts',1),('steam','steam-items','Items',2),('steam','steam-gift-cards','Gift Cards',3),
 ('gta','gta-accounts','Accounts',1),('gta','gta-currency','Currency',2),('gta','gta-items','Items',3),
 ('league-of-legends','lol-accounts','Accounts',1),('league-of-legends','lol-skins','Skins',2),('league-of-legends','lol-rp','RP',3),
 ('discord','discord-items','Items',1),('discord','discord-services','Services',2),
 ('gift-cards-hub','gift-cards-gaming','Gaming',1),('gift-cards-hub','gift-cards-shopping','Shopping',2),
 ('subscriptions','subscriptions-gaming','Gaming',1),('subscriptions','subscriptions-other','Other',2),
 ('software-licenses','software-tools','Tools',1),('software-licenses','software-other','Other',2),
 ('digital-services','coaching','Coaching',1),('digital-services','boosting','Boosting',2),('digital-services','account-services','Account Services',3),('digital-services','custom-services','Custom Work',4),
 ('other-games','other-accounts','Accounts',1),('other-games','other-items','Items',2),('other-games','other-currency','Currency',3))
INSERT INTO categories (parent_id,slug,name,sort_order,hue,glyph,kind)
 SELECT p.id,c.slug,c.name,c.ord,p.hue,p.glyph,'type' FROM c JOIN categories p ON p.slug=c.parent;
UPDATE categories SET rules='Confirm that the game or service terms allow this sale before listing.' WHERE slug LIKE '%accounts' OR slug IN ('robux','boosting','account-services');
INSERT INTO schema_migrations (name) VALUES ('0005_catalog');
