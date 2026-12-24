// The Scene: which pins a person gets, and what each one may show.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStore } from '../src/store/memory.ts';
import { Engine, openNow, sceneKind, SCENE_NEARBY, SCENE_SEARCH } from '../src/engine/engine.ts';
import { createApp } from '../src/app.ts';
import { testAuth, login } from './helpers.mjs';

const setup = () => { const store = new MemoryStore(); return { store, engine: new Engine(store, { delay: 0 }) }; };
const OSU = { south: 39.98, west: -83.04, north: 40.02, east: -82.99 };

test('the first load is what your circle rated plus what you saved, and only places with a position', () => {
  const { engine } = setup(), { places } = engine.scene('ricky');
  assert.ok(places.length > 10);
  const visible = new Set(engine.visibleReviews('ricky').map(r => r.placeId)), saved = new Set(engine.user('ricky').saved);
  for (const p of places) { assert.ok(visible.has(p.id) || saved.has(p.id), p.name); assert.ok(p.lat && p.lon, p.name); }
});

test('a pin shows only opinions the viewer can already read, and only their own saves', () => {
  const { engine } = setup();
  const place = Object.values(engine.d.places).find(p => p.lat && !engine.d.reviews.some(r => r.placeId === p.id) && !Object.values(engine.d.users).some(u => u.saved.includes(p.id)));
  engine.review('aditya', { placeId: place.id, rating: 9, quote: 'Secret spot', tags: [] });
  engine.savePlace('aditya', place.id);
  const seen = engine.scene('ricky').places.find(p => p.id === place.id);
  assert.equal(seen.top.quote, 'Secret spot'); assert.equal(seen.friendScore, 9); assert.equal(seen.saved, false, 'Aditya’s save is not Ricky’s');
  engine.user('ricky').friends = engine.user('ricky').friends.filter(f => f !== 'aditya');
  assert.equal(engine.scene('ricky').places.some(p => p.id === place.id), false);
  const [pin] = engine.scene('ricky', { placeId: place.id }).places;
  assert.equal(pin.top, null, 'asking for the place directly shows no stranger’s opinion'); assert.equal(pin.friendCount, 0);
});

test('the browsing layer stays inside the box, skips known places and shops, and is capped', () => {
  const { engine } = setup(), known = new Set(engine.scene('ricky').places.map(p => p.id));
  const { places, more } = engine.scene('ricky', { box: OSU });
  assert.equal(places.length, SCENE_NEARBY); assert.equal(more, true);
  for (const p of places) { assert.ok(p.lat >= OSU.south && p.lat <= OSU.north && p.lon >= OSU.west && p.lon <= OSU.east); assert.ok(!known.has(p.id)); assert.notEqual(p.kind, 'other'); }
  assert.ok(engine.scene('ricky', { box: OSU, kind: 'coffee' }).places.every(p => p.kind === 'coffee'));
  assert.ok(engine.scene('ricky', { box: OSU, open: true }).places.every(p => p.open === true));
});

test('search ranks name matches first and is capped', () => {
  const { engine } = setup(), { places } = engine.scene('ricky', { q: 'donatos' });
  assert.ok(places.length && places.length <= SCENE_SEARCH); assert.match(places[0].name, /donatos/i);
  assert.equal(engine.scene('ricky', { q: 'zzzzqq' }).places.length, 0);
});

test('open now: listed hours in Columbus time, past midnight, and unknown when unlisted', () => {
  const at = s => Date.parse(s); // December: Columbus is UTC-5. 2026-12-18 is a Friday.
  assert.equal(openNow('Mo-Fr 08:00-19:00', at('2026-12-18T15:00:00Z')), true);
  assert.equal(openNow('Mo-Fr 08:00-19:00', at('2026-12-19T15:00:00Z')), false);
  assert.equal(openNow('Fr 18:00-02:00; Sa 18:00-23:00', at('2026-12-19T06:00:00Z')), true, '1am Saturday, still Friday night');
  assert.equal(openNow('', at('2026-12-18T15:00:00Z')), null);
  assert.equal(openNow('24/7', at('2026-12-18T15:00:00Z')), true);
});

test('kinds: barbecue is food, not a bar; a park is outdoors', () => {
  const kind = category => sceneKind({ category, tags: [] });
  assert.deepEqual(['cafe', 'bar', 'pub', 'restaurant', 'fast_food', 'theatre', 'park', 'clothes'].map(kind), ['coffee', 'bar', 'bar', 'food', 'food', 'live', 'outdoors', 'other']);
});

test('GET /api/scene needs a session and a sensible box', async t => {
  const { store, engine } = setup(), { server } = createApp({ store, engine, authenticate: testAuth });
  await new Promise(r => server.listen(0, '127.0.0.1', r)); t.after(() => { server.closeAllConnections(); server.close(); });
  const get = (q, auth = true) => fetch(`http://127.0.0.1:${server.address().port}/api/scene${q}`, auth ? { headers: { authorization: `Bearer ${login('ricky').token}` } } : {});
  assert.equal((await get('', false)).status, 401);
  assert.ok((await (await get('')).json()).places.length);
  assert.equal((await get('?south=39&west=-83&north=41&east=-82')).status, 200);
  for (const bad of ['?south=39', '?south=41&west=-83&north=39&east=-82', '?south=a&west=-83&north=39&east=-82', '?south=&west=-83&north=39&east=-82']) assert.equal((await get(bad)).status, 400, bad);
  assert.equal((await get('?id=nope')).status, 404);
});
