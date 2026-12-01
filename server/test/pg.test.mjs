// PgStore against a real database. Runs when TEST_DATABASE_URL points at a migrated Supabase database (the local
// stack: `supabase start`); skipped otherwise. It only touches two throwaway users it creates, and deletes them after.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { PgStore, toRows, canonical } from '../src/store/pg.ts';
import { Engine, nextSaturday } from '../src/engine/engine.ts';

const url = process.env.TEST_DATABASE_URL;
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
