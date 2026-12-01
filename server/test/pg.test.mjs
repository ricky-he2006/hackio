// PgStore against a real database. Runs when TEST_DATABASE_URL points at a migrated Supabase database (the local
// stack: `supabase start`); skipped otherwise. It only touches two throwaway users it creates, and deletes them after.
import { seedPlaces } from './helpers.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { PgStore, toRows, canonical } from '../src/store/pg.ts';
import { Engine, nextSaturday } from '../src/engine/engine.ts';
import { DEFAULT_ITEMS } from '../src/engine/catalog.ts';

const url = process.env.TEST_DATABASE_URL;
if (url) await seedPlaces(url);
const opts = { skip: !url && 'TEST_DATABASE_URL not set (start the local Supabase stack to run this)' };
const offline = { delay: 0, search: async () => ({ status: 'unavailable', summary: 'Not connected', sources: [], checkedAt: null }) };

test('every engine write survives a restart unchanged (full state round trip)', opts, async t => {
  const a = randomUUID(), b = randomUUID();
  const first = await PgStore.open(url);
  t.after(async () => { await first.sql`delete from auth.users where id in (${a}, ${b})`; await first.close(); });
  await first.sql`insert into auth.users (id, email, raw_user_meta_data) values (${a}, ${a + '@test.invalid'}, ${first.sql.json({ name: 'Roundtrip Ana' })}), (${b}, ${b + '@test.invalid'}, ${first.sql.json({ name: 'Roundtrip Ben' })})`;
  assert.ok(await first.ensureUser(a)); assert.ok(await first.ensureUser(b));
  const e = new Engine(first, offline);
  e.settings(a, { budget: 40, days: ['Saturday', 'Sunday'], start: '17:00', end: '23:30', dietary: 'vegetarian preferred' });
  e.settings(b, { budget: 40, days: ['Saturday', 'Sunday'], start: '17:00', end: '23:30' });
  e.calendarBlock(a, { date: nextSaturday(), start: '12:00', end: '13:00', title: 'Lunch shift' });
  e.setCompanion(a, { name: 'Pip', species: 'frog', color: '#79D18A' }); e.equip(a, 'bg-disco');
  e.grantItem(a, 'acc-cap', 'reward', 'Weekly reward'); e.equip(a, 'acc-cap');
  const place = Object.values(e.d.places).find(p => /restaurant/i.test(p.category) && p.hours === null);
  const take = e.review(a, { placeId: place.id, rating: 9, quote: 'round trip quote', tags: ['cozy'] });
  e.savePlace(b, place.id);
  e.friendRequest(a, b); e.friendRequest(b, a, true);
  e.like(b, take.id); e.comment(b, take.id, 'agreed');
  e.onboard(a, { answers: [] });
  const { planId } = e.createPlan(a, { friends: [b], date: nextSaturday(), time: '19:00', allowance: 20, placeId: place.id });
  await e.jobs.get(planId);
  const plan = e.d.plans.find(p => p.id === planId);
  assert.equal(plan.state, 'awaiting_approval');
  e.approve(a, planId, plan.revision);
  await e.chat(a, { text: 'hi' });
  // Block and unblock round-trip too; then reconnect so the friendship is there to check below.
  e.block(a, b); e.unblock(a, b); e.friendRequest(a, b); e.friendRequest(b, a, true);
  await first.idle();

  const second = await PgStore.open(url);
  t.after(() => second.close());
  const mine = rows => Object.fromEntries([...rows].map(([table, m]) => [table, [...m].filter(([k]) => k.includes(a) || k.includes(b) || k.includes(planId) || k.includes(take.id)).map(([k, r]) => [k, canonical(r)]).sort()]));
  assert.deepEqual(mine(toRows(second.data)), mine(toRows(first.data)), 'reloaded rows equal what was written');
  const reloaded = second.data.plans.find(p => p.id === planId);
  assert.equal(reloaded.state, 'invited'); assert.deepEqual(reloaded.participants, [a, b]); assert.equal(reloaded.rsvps[a], 'in');
  assert.equal(second.data.users[a].private.budget, 40);
  assert.deepEqual(second.data.users[a].companion, { name: 'Pip', species: 'frog', color: '#79D18A', accent: '#FF6F59', accessory: 'acc-cap', background: 'bg-disco' });
  assert.equal(second.data.users[a].items.find(i => i.itemId === 'acc-cap').detail, 'Weekly reward');
  assert.equal(second.data.users[a].calendar[0].title, 'Lunch shift');
  assert.ok(second.data.users[a].friends.includes(b));
  assert.deepEqual(second.data.reviews.find(r => r.id === take.id).likes, [b]);
  assert.ok(second.data.users[a].threads[planId].messages.length > 0, 'the adventure thread came back');
  assert.equal(second.data.users[a].chat.at(-1).text, e.user(a).chat.at(-1).text, 'chat order is preserved');

  // Deletes persist too.
  e.deleteReview(a, take.id); e.removeFriend(a, b); e.calendarBlock(a, { remove: e.user(a).calendar[0].id });
  await first.idle();
  const third = await PgStore.open(url);
  t.after(() => third.close());
  assert.ok(!third.data.reviews.some(r => r.id === take.id));
  assert.ok(!third.data.users[a].friends.includes(b) && !third.data.users[b].friends.includes(a));
  assert.equal((third.data.users[a].calendar || []).length, 0);
});

test('a negotiation interrupted by a restart comes back as needs-decision, never stuck', opts, async t => {
  const a = randomUUID();
  const store = await PgStore.open(url);
  t.after(async () => { await store.sql`delete from auth.users where id = ${a}`; await store.close(); });
  await store.sql`insert into auth.users (id, email) values (${a}, ${a + '@test.invalid'})`;
  await store.ensureUser(a);
  const id = 'interrupted-' + a.slice(0, 8);
  const place = Object.values(store.data.places)[0];
  store.data.plans.push({ id, hostId: a, participants: [a], title: 'Interrupted', state: 'negotiating', round: 1, revision: 1,
    option: { place, date: nextSaturday(), time: '19:00', allowance: 20, activity: null }, candidates: [], overrides: {}, rsvps: {}, log: [], history: [], warnings: [],
    createdAt: new Date().toISOString(), invitedOnce: false, mode: 'local', query: 'restaurants' });
  store.save(); await store.idle();
  const after = await PgStore.open(url);
  t.after(() => after.close());
  const p = after.data.plans.find(x => x.id === id);
  assert.equal(p.state, 'needs_decision'); assert.match(p.issue, /interrupted/);
});

test('the item catalog in the database matches the copy the tests use', opts, async t => {
  const store = new PgStore(url);
  t.after(() => store.close());
  const rows = await store.sql`select id, kind, name, tier, rarity, price, how_earned, art, sort, seasonal from public.items order by kind, sort`;
  const fromDb = rows.map(r => ({ id: r.id, kind: r.kind, name: r.name, tier: r.tier, rarity: r.rarity, price: r.price, howEarned: r.how_earned, art: r.art, sort: r.sort, seasonal: r.seasonal }));
  const expected = DEFAULT_ITEMS.map(({ startsAt, endsAt, ...i }) => i).sort((a, b) => a.kind.localeCompare(b.kind) || a.sort - b.sort);
  assert.deepEqual(fromDb, expected);
});

test('taste is encrypted at rest: the database holds ciphertext only, and delete removes everything', opts, async t => {
  const { PgTasteRepo } = await import('../src/taste/repo.ts');
  const { randomBytes } = await import('node:crypto');
  const a = randomUUID(), key = randomBytes(32);
  const store = new PgStore(url);
  t.after(async () => { await store.sql`delete from auth.users where id = ${a}`; await store.close(); });
  await store.sql`insert into auth.users (id, email) values (${a}, ${a + '@test.invalid'})`;
  const repo = new PgTasteRepo(store.sql, key);
  await repo.addVersion(a, 'initial', '## Core taste\n- SECRETTASTELINE\n');
  await repo.saveSource(a, { source: 'pinterest', status: 'connected', config: { username: null }, secret: '{"accessToken":"SECRETTOKEN"}', lastPolledAt: null, nextPollAt: null, error: null, connectedAt: new Date().toISOString() });
  await repo.addSignals(a, [{ source: 'share', externalId: 'x', kind: 'link', title: 'Jazz', detail: {}, occurredAt: new Date().toISOString() }]);
  const [row] = await store.sql`select content from public.taste_versions where user_id = ${a}`;
  const [src] = await store.sql`select secret from public.taste_sources where user_id = ${a}`;
  assert.match(row.content, /^enc:v1:/); assert.ok(!row.content.includes('SECRETTASTELINE'));
  assert.match(src.secret, /^enc:v1:/); assert.ok(!src.secret.includes('SECRETTOKEN'));
  assert.match((await repo.latest(a)).markdown, /SECRETTASTELINE/);
  assert.equal(JSON.parse((await repo.sources(a))[0].secret).accessToken, 'SECRETTOKEN');
  await assert.rejects(new PgTasteRepo(store.sql, randomBytes(32)).latest(a), 'another key cannot read it');
  await repo.deleteAll(a);
  for (const table of ['taste_versions', 'taste_signals', 'taste_sources', 'taste_state']) assert.equal((await store.sql`select count(*)::int as n from ${store.sql('public.' + table)} where user_id = ${a}`)[0].n, 0, table);
});

test('calendar storage: titles and tokens encrypted at rest; replacing a source swaps its events', opts, async t => {
  const { PgCalendarRepo } = await import('../src/calendar/repo.ts');
  const { randomBytes } = await import('node:crypto');
  const a = randomUUID(), key = randomBytes(32), store = new PgStore(url);
  t.after(async () => { await store.sql`delete from auth.users where id = ${a}`; await store.close(); });
  await store.sql`insert into auth.users (id, email) values (${a}, ${a + '@test.invalid'})`;
  const repo = new PgCalendarRepo(store.sql, key);
  await repo.saveConnection(a, { provider: 'google', status: 'connected', secret: '{"accessToken":"GTOKEN"}', watch: null, lastSyncedAt: null, error: null, connectedAt: new Date().toISOString() });
  await repo.replaceEvents(a, 'google', [{ source: 'google', externalId: 'e1', start: '2026-12-05T21:00:00.000Z', end: '2026-12-05T22:00:00.000Z', allDay: false, title: 'SECRETMEETING' }]);
  const [row] = await store.sql`select title from public.calendar_events where user_id = ${a}`;
  const [conn] = await store.sql`select secret from public.calendar_connections where user_id = ${a}`;
  assert.match(row.title, /^enc:v1:/); assert.ok(!row.title.includes('SECRETMEETING'));
  assert.match(conn.secret, /^enc:v1:/); assert.ok(!conn.secret.includes('GTOKEN'));
  assert.equal((await repo.events(a, '2026-12-01T00:00:00Z', '2026-12-31T00:00:00Z'))[0].title, 'SECRETMEETING');
  assert.equal((await repo.eventsFrom('2026-12-01T00:00:00Z')).find(x => x.userId === a).event.title, null, 'the cache load never decrypts titles');
  await repo.replaceEvents(a, 'google', []);
  assert.equal((await repo.events(a, '2026-12-01T00:00:00Z', '2026-12-31T00:00:00Z')).length, 0);
  await repo.removeConnection(a, 'google');
  assert.equal((await repo.connections(a)).length, 0);
});
