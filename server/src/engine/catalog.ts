/** The v1 item catalog, as inserted by the migrations in supabase/migrations (companions, habits_rewards, more_items). The database is the source of
 *  truth in production; this copy seeds MemoryStore for tests, and test/pg.test.mjs checks the two stay identical. */
import type { Item } from './types.ts';

const item = (id: string, kind: Item['kind'], name: string, tier: Item['tier'], rarity: Item['rarity'], price: number | null, howEarned: string, sort: number, art?: Item['art'], seasonal = false): Item =>
  ({ id, kind, name, tier, rarity, price, howEarned, art: art || (kind === 'background' ? { background: id.slice(3) } : { accessory: id.slice(4) }), sort, startsAt: null, endsAt: null, seasonal });

export const DEFAULT_ITEMS: Item[] = [
  item('bg-lavender', 'background', 'Lavender', 'starter', null, null, 'Starter item', 10),
  item('bg-disco', 'background', 'Disco night', 'starter', null, null, 'Starter item', 20),
  item('bg-sunny', 'background', 'Sunny day', 'shop', 'common', 100, 'From the shop', 30),
  item('bg-park', 'background', 'Park', 'achievement', null, null, 'Unlocked: Wanderer (10 new places)', 40),
  item('bg-stage', 'background', 'Stage lights', 'shop', 'rare', 600, 'From the shop', 50),
  item('acc-shades', 'accessory', 'Shades', 'shop', 'common', 100, 'From the shop', 10, { accessory: 'shades', accent: '#1D1A2F' }),
  item('acc-cap', 'accessory', 'Red cap', 'shop', 'common', 100, 'From the shop', 20, { accessory: 'cap', accent: '#FF6F59' }),
  item('acc-headphones', 'accessory', 'Studio cans', 'shop', 'uncommon', 250, 'From the shop', 30, { accessory: 'headphones', accent: '#FFD666' }),
  item('acc-beanie', 'accessory', 'Beanie', 'achievement', null, null, 'Unlocked: Regular (10 sessions of one habit)', 40, { accessory: 'beanie', accent: '#FF6F59' }),
  item('acc-snow-beanie', 'accessory', 'Snow beanie', 'shop', 'uncommon', 400, 'From the shop (seasonal)', 5, { accessory: 'beanie', accent: '#9CC8FF' }, true),
  item('acc-tour-cap', 'accessory', 'Tour cap', 'shop', 'uncommon', 250, 'From the shop', 35, { accessory: 'cap', accent: '#B79CFF' }),
  item('acc-gold-cans', 'accessory', 'Gold cans', 'shop', 'rare', 600, 'From the shop', 38, { accessory: 'headphones', accent: '#F6A8CC' }),
  item('acc-jacket', 'accessory', 'Matching jacket', 'achievement', null, null, 'Unlocked: Duo (5 plans with one friend)', 50, { accessory: 'jacket', accent: '#79D18A' }),
  item('bg-confetti', 'background', 'Confetti', 'achievement', null, null, 'Unlocked: Crew (a plan with 4+ friends)', 60),
  item('acc-star-shades', 'accessory', 'Star shades', 'achievement', null, null, 'Unlocked: On a Roll (7-day streak)', 55, { accessory: 'shades', accent: '#FFD666' }),
  item('bg-gold', 'background', 'Gold hour', 'achievement', null, null, 'Unlocked: Devoted (50 sessions of one habit)', 70),
  item('acc-party-cap', 'accessory', 'Party cap', 'achievement', null, null, 'Unlocked: Plus One (a friend you invited completed a plan with you)', 56, { accessory: 'cap', accent: '#79D18A' }),
  item('acc-rose-shades', 'accessory', 'Rose shades', 'shop', 'common', 100, 'From the shop', 12, { accessory: 'shades', accent: '#F6A8CC' }),
  item('acc-sunny-cap', 'accessory', 'Sunny cap', 'shop', 'common', 100, 'From the shop', 22, { accessory: 'cap', accent: '#FFD666' }),
  item('acc-lilac-beanie', 'accessory', 'Lilac beanie', 'shop', 'common', 100, 'From the shop', 24, { accessory: 'beanie', accent: '#B79CFF' }),
  item('acc-mint-cans', 'accessory', 'Mint cans', 'shop', 'uncommon', 250, 'From the shop', 32, { accessory: 'headphones', accent: '#79D18A' }),
  item('acc-ocean-shades', 'accessory', 'Ocean shades', 'shop', 'uncommon', 250, 'From the shop', 34, { accessory: 'shades', accent: '#9CC8FF' }),
  item('acc-denim-jacket', 'accessory', 'Denim jacket', 'shop', 'rare', 600, 'From the shop', 39, { accessory: 'jacket', accent: '#9CC8FF' }),
  item('acc-trail-jacket', 'accessory', 'Trail jacket', 'achievement', null, null, 'Unlocked: Explorer (25 new places)', 57, { accessory: 'jacket', accent: '#FF6F59' }),
  item('acc-encore-cans', 'accessory', 'Encore cans', 'achievement', null, null, 'Unlocked: Encore (30-day streak)', 58, { accessory: 'headphones', accent: '#FF6F59' }),
  item('acc-bestie-shades', 'accessory', 'Bestie shades', 'achievement', null, null, 'Unlocked: Inseparable (10 plans with one friend)', 59, { accessory: 'shades', accent: '#B79CFF' }),
];
export const catalogMap = () => Object.fromEntries(DEFAULT_ITEMS.map(i => [i.id, { ...i, art: { ...i.art } }]));
