/** Builds the starting state from the seed workbook export (data/seed.json). Used by MemoryStore and the database seed script. */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Place, Review, State, User, Weekday } from './types.ts';
import { proactiveDefaults } from './util.ts';

const here = dirname(fileURLToPath(import.meta.url));
export const SEED_PATH = resolve(here, '../../../data/seed.json');
export const CURATED_PATH = resolve(here, '../../../data/demo-opinions.json');

/** The four prepared accounts. In the database they become real auth users with dev-only passwords (see seed-db.ts). */
export const MAIN_IDS = ['ricky', 'aditya', 'arnav', 'daniel'];
const idMap: Record<string, string> = { U001: 'ricky', U002: 'aditya', U003: 'arnav', U004: 'daniel' };
export const normalizeId = (id: string) => idMap[id] || String(id).replace(/^u_/, '');
const score = (sentiment: string) => sentiment === 'positive' ? 8.5 : sentiment === 'negative' ? 3.5 : 6;

type Row = Record<string, any>;
export const opinionReviews = (rows: Row[]): Review[] => rows.map(r => ({
  id: r.opinion_id, userId: normalizeId(r.user_id), placeId: r.place_id, quote: r.original_quote,
  rating: score(r.sentiment), tags: [r.tag], date: r.date, synthetic: true, likes: [],
}));

export function buildSeed(raw: Row): State {
  const users: Record<string, User> = Object.create(null);
  for (const [index, row] of (raw.Users as Row[]).entries()) {
    const id = normalizeId(row.user_id);
    const p = raw.Private_Context.find((x: Row) => x.user_id === row.user_id);
    const a = raw.Availability.find((x: Row) => x.user_id === row.user_id);
    users[id] = { id, name: row.name, area: row.home_area, color: ['purple', 'orange', 'green', 'blue'][index], fictional: false,
      friends: MAIN_IDS.filter(x => x !== id),
      private: { budget: Number(p.budget_limit_usd), dietary: p.dietary_preference, preferences: p.private_note, interests: row.likes,
        start: a.start_local, end: a.end_local, energy: 'medium', days: ['Saturday', 'Sunday'], memories: [] },
      chat: [], pendingMemory: null, saved: [], onboarded: false, proactive: proactiveDefaults() };
  }
  for (const row of raw['Demo People'] as Row[]) {
    const p = raw['Demo Private'].find((x: Row) => x.user_id === row.user_id);
    users[row.user_id] = { id: row.user_id, name: row.display_name, area: row.home_area, color: 'sand', fictional: true, friends: [],
      private: { budget: Number(p?.max_budget_usd || 25), dietary: p?.dietary_preference || '', preferences: p?.vibe_preference || '', interests: row.interests,
        start: '18:00', end: '23:00', energy: p?.energy || 'medium', days: ['Friday', 'Saturday', 'Sunday'] as Weekday[], memories: [] },
      saved: [], chat: [], pendingMemory: null, proactive: proactiveDefaults() };
  }
  for (const edge of raw['Demo Friendships'] as Row[]) {
    const a = normalizeId(edge.user_id_a), b = normalizeId(edge.user_id_b);
    if (users[a] && users[b]) { users[a].friends.push(b); users[b].friends.push(a); }
  }
  for (const user of Object.values(users)) user.friends = [...new Set(user.friends)];
  // Demo people get a companion and a few items so friend profiles have something to show. The four main accounts
  // start without one: creating it is onboarding step 1.
  const SPECIES = ['blob', 'bear', 'bunny', 'frog', 'duck', 'pup'] as const, COLORS = ['#B79CFF', '#FFD666', '#79D18A', '#9CC8FF', '#F6A8CC', '#FFB86B'];
  const NAMES = ['Bean', 'Mochi', 'Pip', 'Taro', 'Nori', 'Biscuit', 'Juniper', 'Pickle', 'Clover', 'Waffle', 'Sprout', 'Olive'];
  const ACCESSORIES = [null, 'acc-shades', 'acc-cap', 'acc-headphones', 'acc-beanie'], BACKGROUNDS = ['bg-lavender', 'bg-disco', 'bg-sunny', 'bg-park', 'bg-stage'];
  Object.values(users).filter(u => u.fictional).forEach((u, i) => {
    const accessory = ACCESSORIES[i % ACCESSORIES.length], background = BACKGROUNDS[(i * 2) % BACKGROUNDS.length];
    u.companion = { name: NAMES[i % NAMES.length], species: SPECIES[i % SPECIES.length], color: COLORS[(i * 5) % COLORS.length], accent: '#FF6F59', accessory, background };
    const at = '2026-11-01T12:00:00.000Z';
    u.items = [{ itemId: 'bg-lavender', source: 'starter', detail: null, earnedAt: at }, { itemId: 'bg-disco', source: 'starter', detail: null, earnedAt: at }];
    for (const id of [accessory, background]) if (id && !u.items.some(o => o.itemId === id))
      u.items.push({ itemId: id, source: id === 'acc-beanie' || id === 'bg-park' ? 'achievement' : 'shop', detail: id === 'acc-beanie' ? 'Unlocked: 10 climbing sessions' : id === 'bg-park' ? 'Unlocked: 10 new places' : null, earnedAt: at });
  });
  const places: Record<string, Place> = Object.create(null);
  for (const p of raw.Places as Row[]) places[p.place_id] = { id: p.place_id, name: p.name, category: p.category, area: p.area, address: p.address,
    tags: p.search_tags.split(',').filter(Boolean), source: p.source_url, hours: p.opening_hours || null, price: p.price_usd ? Number(p.price_usd) : null, provenance: 'Workbook venue; details unverified' };
  for (const p of raw['OSM All Columbus'] as Row[]) places[p.place_id] = { id: p.place_id, name: p.name, category: p.category, area: p.osu_cluster === 'CORE' ? 'OSU campus' : p.osu_cluster === 'NEAR' ? 'Near OSU' : 'Columbus',
    address: p.address, tags: (p.cuisine || '').split(';').filter(Boolean), source: p.website || p.osm_url, osmUrl: p.osm_url,
    hours: p.opening_hours_raw || null, price: null, distance: Number(p.distance_osu_km), lat: Number(p.lat), lon: Number(p.lon), provenance: 'OpenStreetMap · unverified community data' };
  const reviews = opinionReviews(raw.Opinions);
  reviews.push(...(raw['Demo Reviews'] as Row[]).map(r => ({ id: r.opinion_id, userId: r.user_id, placeId: r.place_id, quote: r.original_quote_demo,
    rating: score(r.sentiment), tags: [r.tag], date: '2026-10-21', synthetic: true, likes: [] })));
  // Hand-written demo opinions live outside the workbook export so a re-import keeps them.
  if (existsSync(CURATED_PATH)) {
    const known = new Set(reviews.map(r => r.id));
    for (const r of opinionReviews(JSON.parse(readFileSync(CURATED_PATH, 'utf8')))) if (!known.has(r.id) && places[r.placeId] && users[r.userId]) reviews.push(r);
  }
  return { version: 1, revision: 1, users, places, reviews, plans: [], facts: Object.create(null), requests: [], opportunities: [], createdAt: new Date().toISOString() };
}

export const loadSeed = (path = SEED_PATH) => buildSeed(JSON.parse(readFileSync(path, 'utf8')));
