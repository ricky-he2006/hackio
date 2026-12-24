-- More to earn and buy: new colors of the accessories the app already draws, and achievements built on the rule types
-- the rewards service already understands. server/src/engine/catalog.ts mirrors the items (test/pg.test.mjs compares).
insert into public.items (id, kind, name, tier, rarity, price, how_earned, art, sort, seasonal) values
  ('acc-rose-shades', 'accessory', 'Rose shades', 'shop', 'common', 100, 'From the shop', '{"accessory":"shades","accent":"#F6A8CC"}', 12, false),
  ('acc-sunny-cap', 'accessory', 'Sunny cap', 'shop', 'common', 100, 'From the shop', '{"accessory":"cap","accent":"#FFD666"}', 22, false),
  ('acc-lilac-beanie', 'accessory', 'Lilac beanie', 'shop', 'common', 100, 'From the shop', '{"accessory":"beanie","accent":"#B79CFF"}', 24, false),
  ('acc-mint-cans', 'accessory', 'Mint cans', 'shop', 'uncommon', 250, 'From the shop', '{"accessory":"headphones","accent":"#79D18A"}', 32, false),
  ('acc-ocean-shades', 'accessory', 'Ocean shades', 'shop', 'uncommon', 250, 'From the shop', '{"accessory":"shades","accent":"#9CC8FF"}', 34, false),
  ('acc-denim-jacket', 'accessory', 'Denim jacket', 'shop', 'rare', 600, 'From the shop', '{"accessory":"jacket","accent":"#9CC8FF"}', 39, false),
  ('acc-trail-jacket', 'accessory', 'Trail jacket', 'achievement', null, null, 'Unlocked: Explorer (25 new places)', '{"accessory":"jacket","accent":"#FF6F59"}', 57, false),
  ('acc-encore-cans', 'accessory', 'Encore cans', 'achievement', null, null, 'Unlocked: Encore (30-day streak)', '{"accessory":"headphones","accent":"#FF6F59"}', 58, false),
  ('acc-bestie-shades', 'accessory', 'Bestie shades', 'achievement', null, null, 'Unlocked: Inseparable (10 plans with one friend)', '{"accessory":"shades","accent":"#B79CFF"}', 59, false)
on conflict (id) do nothing;

insert into public.achievements (id, name, description, rule, reward_item, coins, paired, sort) values
  ('explorer', 'Explorer', '25 new places', '{"type":"new_places","count":25}', 'acc-trail-jacket', 0, false, 45),
  ('inseparable', 'Inseparable', '10 plans with the same friend', '{"type":"plans_with_friend","count":10}', 'acc-bestie-shades', 0, true, 55),
  ('full-house', 'Full House', 'A plan with 6 or more friends', '{"type":"plan_size","count":7}', null, 150, false, 65),
  ('ringleader', 'Ringleader', '3 friends you invited complete a plan with you', '{"type":"referral_plan","count":3}', null, 200, false, 75),
  ('encore', 'Encore', '30-day streak', '{"type":"streak","count":30}', 'acc-encore-cans', 0, false, 85)
on conflict (id) do nothing;
