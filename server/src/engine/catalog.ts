/** The v1 item catalog, as inserted by supabase/migrations/20261201000001_companions.sql. The database is the source of
 *  truth in production; this copy seeds MemoryStore for tests, and test/pg.test.mjs checks the two stay identical. */
import type { Item } from './types.ts';

const item = (id: string, kind: Item['kind'], name: string, tier: Item['tier'], rarity: Item['rarity'], price: number | null, howEarned: string, sort: number): Item =>
  ({ id, kind, name, tier, rarity, price, howEarned, art: kind === 'background' ? { background: id.slice(3) } : { accessory: id.slice(4) }, sort, startsAt: null, endsAt: null });

export const DEFAULT_ITEMS: Item[] = [
  item('bg-lavender', 'background', 'Lavender', 'starter', null, null, 'Starter item', 10),
  item('bg-disco', 'background', 'Disco night', 'starter', null, null, 'Starter item', 20),
  item('bg-sunny', 'background', 'Sunny day', 'shop', 'common', 100, 'From the shop', 30),
  item('bg-park', 'background', 'Park', 'achievement', null, null, 'Unlocked: Wanderer (10 new places)', 40),
  item('bg-stage', 'background', 'Stage lights', 'shop', 'rare', 600, 'From the shop', 50),
  item('acc-shades', 'accessory', 'Shades', 'shop', 'common', 100, 'From the shop', 10),
  item('acc-cap', 'accessory', 'Cap', 'shop', 'common', 100, 'From the shop', 20),
  item('acc-headphones', 'accessory', 'Headphones', 'shop', 'uncommon', 250, 'From the shop', 30),
  item('acc-beanie', 'accessory', 'Beanie', 'achievement', null, null, 'Unlocked: Regular (10 sessions of one habit)', 40),
];
export const catalogMap = () => Object.fromEntries(DEFAULT_ITEMS.map(i => [i.id, { ...i, art: { ...i.art } }]));
