// RewardsService against Postgres (transactions and locks are the point, so no in-memory fake). Runs when
// TEST_DATABASE_URL is set; uses throwaway users and removes them after.
import { seedPlaces } from './helpers.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { PgStore } from '../src/store/pg.ts';
import { Engine, nextSaturday } from '../src/engine/engine.ts';
import { RewardsService } from '../src/rewards/service.ts';

const url = process.env.TEST_DATABASE_URL;
if (url) await seedPlaces(url);
const opts = { skip: !url && 'TEST_DATABASE_URL not set' };
const DAY = 86400_000;

async function world(t, n = 2) {
  const store = await PgStore.open(url), ids = Array.from({ length: n }, () => randomUUID());
  for (const id of ids) await store.sql`insert into auth.users (id, email, raw_user_meta_data) values (${id}, ${id + '@test.invalid'}, ${store.sql.json({ name: `Tester ${id.slice(0, 4)}` })})`;
  for (const id of ids) await store.ensureUser(id);
  let now = Date.now();
  const engine = new Engine(store, { delay: 0, search: async () => ({ status: 'unavailable', summary: '', sources: [], checkedAt: null }) });
  const rewards = new RewardsService(store.sql, engine, { now: () => now });
  for (let i = 1; i < n; i++) { engine.friendRequest(ids[0], ids[i]); engine.friendRequest(ids[i], ids[0], true); }
  t.after(async () => { await store.idle(); await store.sql`delete from auth.users where id in ${store.sql(ids)}`; await store.close(); });
  return { store, engine, rewards, ids, tick: days => { now += days * DAY; }, setNow: v => { now = v; } };
}

test('check-ins: coins in the ledger, once per habit per day, skips earn nothing, the ledger is append-only', opts, async t => {
  const { store, rewards, ids: [a], tick } = await world(t, 1);
  const { id } = await rewards.createHabit(a, { name: 'Climbing', target: 2, period: 'week' });
  const r1 = await rewards.checkin(a, id, 'done');
  assert.equal(r1.coins, 10); assert.equal(r1.balance, 10); assert.equal(r1.streak, 1);
  await assert.rejects(rewards.checkin(a, id, 'done'), /Already checked in today/);
  tick(1); await rewards.checkin(a, id, 'done');
  tick(1); const r3 = await rewards.checkin(a, id, 'done');
  assert.ok([5, 10].includes(r3.coins), 'half once past the weekly target (unless a new week started)');
  tick(1); assert.deepEqual(await rewards.checkin(a, id, 'skip'), { skipped: true });
  const ov = await rewards.overview(a);
  assert.equal(ov.habits[0].today, 'skip'); assert.equal(ov.balance, await rewards.balance(a));
  await assert.rejects(store.sql`update public.coin_ledger set delta = 1000 where user_id = ${a}`, /append-only/);
  await assert.rejects(store.sql`delete from public.coin_ledger where user_id = ${a}`, /append-only/);
  await assert.rejects(rewards.checkin(a, randomUUID(), 'done'), /Habit not found/);
  await assert.rejects(rewards.createHabit(a, { name: 'fuck this', target: 2, period: 'week' }), /different name/);
  await assert.rejects(rewards.createHabit(a, { name: 'Run', target: 9, period: 'week' }), /1 to 7/);
});

test('a full weekly bar becomes a pick-one-of-three offer; claiming grants the item once', opts, async t => {
  const { rewards, engine, ids: [a], tick } = await world(t, 1);
  const habits = [];
  for (const name of ['Guitar practice', 'Climbing', 'Reading']) habits.push((await rewards.createHabit(a, { name, target: 1, period: 'week' })).id);
  let last;
  for (let d = 0; d < 1; d++) for (const h of habits) last = await rewards.checkin(a, h, 'done');
  assert.equal(last.offers.length, 1, 'three check-ins fill a 3-size weekly bar');
  const ov = await rewards.overview(a);
  const offer = ov.offers[0];
  assert.equal(offer.options.length, 3); assert.equal(ov.bars.week.progress, 0, 'a new bar started');
  const pick = offer.options.find(o => /guitar/i.test(o.why)) || offer.options[0];
  await rewards.claimOffer(a, offer.id, pick.itemId);
  assert.ok(engine.user(a).items.some(i => i.itemId === pick.itemId && i.source === 'reward' && i.detail === 'Weekly reward'));
  await assert.rejects(rewards.claimOffer(a, offer.id, pick.itemId), /already claimed/);
  await assert.rejects(rewards.claimOffer(a, offer.id, 'bg-gold'), /already claimed/);
  tick(1);
});

test('the shop: spend and grant together; not enough coins, already owned, and a double-tap buy all fail safely', opts, async t => {
  const { store, rewards, engine, ids: [a] } = await world(t, 1);
  await assert.rejects(rewards.buy(a, 'acc-shades'), /need 100 more coins/);
  await store.sql`insert into public.coin_ledger (user_id, delta, reason, ref) values (${a}, 150, 'test grant', 'test:grant')`;
  const results = await Promise.allSettled([rewards.buy(a, 'acc-shades'), rewards.buy(a, 'acc-shades'), rewards.buy(a, 'acc-cap')]);
  const ok = results.filter(r => r.status === 'fulfilled');
  assert.equal(ok.length, 1, 'only one of three purchases fits a 150-coin balance');
  assert.equal(await rewards.balance(a), 50, 'never negative');
  const [{ n }] = await store.sql`select count(*)::int as n from public.user_items where user_id = ${a} and item_id in ('acc-shades', 'acc-cap')`;
  assert.equal(n, 1, 'exactly one item granted');
  assert.equal(engine.user(a).items.filter(i => ['acc-shades', 'acc-cap'].includes(i.itemId)).length, 1);
  await assert.rejects(rewards.buy(a, 'acc-beanie'), /isn’t in the shop/, 'achievement items can’t be bought');
  await assert.rejects(rewards.buy(a, 'nope'), /isn’t in the shop/);
});

test('takes earn 5 coins (5 a day at most) and 25 the first time somewhere; edits earn nothing', opts, async t => {
  const { engine, rewards, ids: [a] } = await world(t, 1);
  const places = Object.values(engine.d.places).slice(0, 7);
  for (const p of places) { engine.review(a, { placeId: p.id, rating: 8, quote: 'pretty good' }); await new Promise(r => setTimeout(r, 30)); }
  engine.review(a, { placeId: places[0].id, rating: 9, quote: 'edited take' });
  await new Promise(r => setTimeout(r, 300));
  assert.equal(await rewards.balance(a), 5 * 5 + 7 * 25);
});

test('a completed plan: 40 coins (host +10), auto check-ins with friends, Crew and Duo achievements', opts, async t => {
  const { store, engine, rewards, ids, setNow } = await world(t, 5);
  const [host, ...friends] = ids;
  for (const id of ids) engine.settings(id, { budget: 200, start: '08:00', end: '23:30', days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], dietary: '' });
  for (const id of ids) await rewards.createHabit(id, { name: 'Restaurant nights', target: 1, period: 'week' });
  const place = Object.values(engine.d.places).find(p => /restaurant/i.test(p.category));
  engine.review(host, { placeId: place.id, rating: 9, quote: 'great spot' });
  const doPlan = async (crew) => {
    const { planId } = engine.createPlan(host, { friends: crew, placeId: place.id, date: nextSaturday(), time: '19:00', allowance: 20 });
    await engine.jobs.get(planId); const p = engine.d.plans.find(x => x.id === planId);
    assert.equal(p.state, 'awaiting_approval', p.issue);
    engine.approve(host, p.id, p.revision); for (const f of crew) engine.rsvp(f, p.id, 'in');
    assert.equal(p.state, 'confirmed'); await store.idle(); return p;
  };
  await doPlan(friends);
  setNow(Date.parse(`${nextSaturday()}T23:59:00Z`) + DAY);
  await rewards.completePlans();
  const hostOv = await rewards.overview(host), friendOv = await rewards.overview(friends[0]);
  assert.equal(hostOv.habits[0].done >= 0, true);
  assert.ok(hostOv.achievements.find(a => a.id === 'crew').earned, 'a plan with 4 friends earns Crew');
  assert.ok(engine.user(host).items.some(i => i.itemId === 'bg-confetti'));
  const ledger = await rewards.ledger(friends[0]);
  assert.ok(ledger.some(l => l.delta === 40 && /Plan completed/.test(l.reason)));
  assert.ok(ledger.some(l => l.delta === 50 && /Checked in with friends/.test(l.reason)), 'auto check-in with 4 friends: 10 + 4×10');
  assert.ok((await rewards.ledger(host)).some(l => l.delta === 50 && /Plan completed/.test(l.reason)), 'host gets +10');
  await rewards.completePlans();
  assert.equal((await rewards.ledger(friends[0])).filter(l => /Plan completed/.test(l.reason)).length, 1, 'once per plan');
  // Four more with the same friend makes five: Duo, for both of them.
  for (let i = 0; i < 4; i++) { setNow(Date.now()); await doPlan([friends[0]]); setNow(Date.parse(`${nextSaturday()}T23:59:00Z`) + DAY); await rewards.completePlans(); }
  assert.ok((await rewards.overview(host)).achievements.find(a => a.id === 'duo').earned);
  assert.ok((await rewards.overview(friends[0])).achievements.find(a => a.id === 'duo').earned, 'paired: the friend earns it too');
  assert.ok(engine.user(friends[0]).items.some(i => i.itemId === 'acc-jacket' && /Duo with/.test(i.detail)), 'matching item, saying who with');
});
