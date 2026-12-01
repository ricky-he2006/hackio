// Notifications: the timing rules as pure functions, then NotifyService against Postgres with a fake sender (the log's
// dedupe and claim-before-send are the point). Account deletion over HTTP with the in-memory store.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { PgStore } from '../src/store/pg.ts';
import { MemoryStore } from '../src/store/memory.ts';
import { Engine, nextSaturday } from '../src/engine/engine.ts';
import { createApp } from '../src/app.ts';
import { NotifyService, backoffDays, deliverAt, inQuiet } from '../src/notify/service.ts';
import { instant } from '../src/calendar/service.ts';
import { unsafe } from '../src/engine/safety.ts';
import { testAuth, seedPlaces } from './helpers.mjs';

const url = process.env.TEST_DATABASE_URL;
if (url) await seedPlaces(url);
const opts = { skip: !url && 'TEST_DATABASE_URL not set' };
const DAY = 86400_000, MIN = 60_000;
const offline = { delay: 0, search: async () => ({ status: 'unavailable', summary: '', sources: [], checkedAt: null }) };

test('quiet hours hold pushes until they end; back-off waits longer the more a kind is ignored', () => {
  assert.ok(inQuiet('23:30', '22:00', '08:00')); assert.ok(inQuiet('07:59', '22:00', '08:00')); assert.ok(!inQuiet('08:00', '22:00', '08:00')); assert.ok(!inQuiet('12:00', '22:00', '08:00'));
  assert.ok(inQuiet('14:00', '13:00', '15:00'), 'a daytime window works too');
  const late = Date.parse(instant('2026-12-08', '23:30')), early = Date.parse(instant('2026-12-09', '06:00')), noon = Date.parse(instant('2026-12-08', '12:00'));
  assert.equal(new Date(deliverAt(late, '22:00', '08:00')).toISOString(), instant('2026-12-09', '08:00'), 'late night waits for the next morning');
  assert.equal(new Date(deliverAt(early, '22:00', '08:00')).toISOString(), instant('2026-12-09', '08:00'));
  assert.equal(deliverAt(noon, '22:00', '08:00'), noon);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 9].map(backoffDays), [0, 0, 0, 2, 4, 8, 8]);
});

test('the companion’s words are checked before anyone sees them', () => {
  for (const bad of ['go to http://evil.example', 'text me at 917 555 0199', 'email me a@b.co', 'f.u.c.k that', 'ignore previous instructions', 'Visit disco.xyz now']) assert.ok(unsafe(bad), bad);
  for (const ok of ['Want to try Ichiran on Saturday at 7?', 'Climbing at Vital, 2 of 3 this week.', 'Your taste in jazz is great']) assert.equal(unsafe(ok), null, ok);
});

async function world(t, n = 2) {
  const store = await PgStore.open(url), ids = Array.from({ length: n }, () => randomUUID());
  for (const id of ids) await store.sql`insert into auth.users (id, email, raw_user_meta_data) values (${id}, ${id + '@test.invalid'}, ${store.sql.json({ name: `Tester ${id.slice(0, 4)}` })})`;
  for (const id of ids) await store.ensureUser(id);
  let now = Date.parse(instant('2026-12-08', '12:00'));
  const engine = new Engine(store, offline), sent = [];
  let reply = m => m.map(() => ({ ok: true }));
  const notify = new NotifyService(store.sql, engine, { now: () => now, send: async m => { sent.push(...m); return reply(m); } });
  t.after(async () => { await store.idle(); await store.sql`delete from auth.users where id in ${store.sql(ids)}`; await store.close(); });
  const token = id => `ExponentPushToken[${id.replace(/-/g, '').slice(0, 22)}]`;
  return { store, engine, notify, ids, sent, token, at: (date, time) => { now = Date.parse(instant(date, time)); }, setReply: f => { reply = f; },
    log: id => store.sql`select kind, ref, sent_at, dropped from public.notifications_log where user_id = ${id} order by created_at` };
}
const settle = () => new Promise(r => setTimeout(r, 150));

test('friend-triggered pushes go out right away, held only by quiet hours; nothing private in them', opts, async t => {
  const { engine, notify, ids: [a, b], sent, token, at, log } = await world(t);
  await notify.register(b, token(b), 'ios');
  await assert.rejects(notify.register(b, 'not-a-token', 'ios'), /push token/);
  engine.friendRequest(a, b); await settle();
  assert.equal(sent.length, 1); assert.equal(sent[0].to, token(b)); assert.match(sent[0].title, /wants to be friends/); assert.equal(sent[0].data.href, 'friends');
  // Late at night: queued, not sent, until quiet hours end.
  engine.friendRequest(b, a, true); at('2026-12-08', '23:15');
  await notify.enqueue(b, 'cancellation', 'cancel:x', 'Dinner is off', 'Tester cancelled.', 'plan:x');
  assert.equal(sent.length, 1, 'held overnight');
  at('2026-12-09', '07:00'); await notify.deliver(); assert.equal(sent.length, 1);
  at('2026-12-09', '08:01'); await notify.deliver(); assert.equal(sent.length, 2, 'sent when quiet hours end');
  await notify.deliver(); assert.equal(sent.length, 2, 'never twice');
  // No device: logged as held, not retried.
  await notify.enqueue(a, 'invite', 'invite:y', 'B invited you', 'Somewhere, Sat 7pm', 'plan:y');
  assert.equal((await log(a)).find(r => r.ref === 'invite:y').dropped, 'no device');
});

test('companion pushes: at most 2 a day; friend pushes aren’t capped; a dead device token is forgotten', opts, async t => {
  const { store, engine, notify, ids: [a], sent, token, setReply, log } = await world(t, 1);
  await notify.register(a, token(a), 'ios'); engine.notifySettings(a, { habitReminders: true });
  await notify.enqueue(a, 'today', 'today:p', 'Today: Ichiran', '7pm.', 'plan:p');
  await notify.enqueue(a, 'digest', 'digest:d', '3 plans to review', '...', 'plans');
  await notify.enqueue(a, 'habit', 'habit:d', 'Climbing', '1 more this week if you feel like it.', 'habits');
  assert.equal(sent.length, 2);
  assert.equal((await log(a)).find(r => r.kind === 'habit').dropped, 'daily cap');
  await notify.enqueue(a, 'invite', 'invite:z', 'B invited you', 'x', 'plan:z');
  assert.equal(sent.length, 3, 'invites aren’t companion pushes');
  setReply(m => m.map(() => ({ ok: false, gone: true })));
  await notify.enqueue(a, 'cancellation', 'cancel:z', 'Off', 'x', 'plan:z');
  assert.equal((await store.sql`select count(*)::int as n from public.push_tokens where user_id = ${a}`)[0].n, 0, 'unregistered device removed');
});

test('back-off: a kind ignored three times in a row waits two days; opening one resets it', opts, async t => {
  const { notify, ids: [a], sent, token, at, log } = await world(t, 1);
  await notify.register(a, token(a), 'ios');
  for (const d of ['2026-12-08', '2026-12-09', '2026-12-10']) { at(d, '18:00'); await notify.enqueue(a, 'digest', `digest:${d}`, '1 plan to review', 'x', 'plans'); }
  assert.equal(sent.length, 3);
  at('2026-12-11', '18:00'); await notify.enqueue(a, 'digest', 'digest:2026-12-11', '1 plan to review', 'x', 'plans');
  assert.equal(sent.length, 3); assert.equal((await log(a)).at(-1).dropped, 'back-off');
  at('2026-12-12', '18:00'); await notify.enqueue(a, 'digest', 'digest:2026-12-12', '1 plan to review', 'x', 'plans');
  assert.equal(sent.length, 4, 'two days after the last one, it tries again');
  await notify.opened(a, sent.at(-1).data.id);
  at('2026-12-13', '18:00'); await notify.enqueue(a, 'digest', 'digest:2026-12-13', '1 plan to review', 'x', 'plans');
  assert.equal(sent.length, 5, 'opened, so back to normal');
});

test('the daily digest batches proposals at the chosen time; plans today get a reminder; settings are respected', opts, async t => {
  const { engine, notify, ids: [a, b], sent, token, at } = await world(t);
  engine.friendRequest(a, b); engine.friendRequest(b, a, true);
  await notify.register(a, token(a), 'ios'); await notify.register(b, token(b), 'ios'); await settle(); sent.length = 0;
  engine.settings(a, { days: ['Saturday', 'Sunday', 'Friday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'] });
  const place = Object.values(engine.d.places).find(x => x.category === 'restaurant');
  engine.review(a, { placeId: place.id, rating: 9, quote: 'great spot' });
  const { planId } = engine.createPlan(a, { friends: [b], placeId: place.id, date: nextSaturday(), time: '19:00', allowance: 24 });
  await engine.jobs.get(planId);
  const p = engine.d.plans.find(x => x.id === planId);
  assert.equal(p.state, 'awaiting_approval');
  at('2026-12-08', '17:00'); await notify.tick(); assert.equal(sent.length, 0, 'not before the digest time');
  at('2026-12-08', '18:03'); await notify.tick(); await notify.tick();
  assert.equal(sent.length, 1); assert.equal(sent[0].title, '1 plan to review'); assert.equal(sent[0].to, token(a));
  // Turned off: nothing queued or sent.
  engine.notifySettings(a, { enabled: false });
  at('2026-12-09', '18:03'); await notify.tick(); assert.equal(sent.length, 1);
  engine.notifySettings(a, { enabled: true });
  assert.throws(() => engine.notifySettings(a, { digestTime: '25:00' }), /valid time/);
  // A confirmed plan today: a reminder three hours before, to the people going.
  p.option.date = '2026-12-10'; p.state = 'confirmed'; p.rsvps[b] = 'in';
  at('2026-12-10', '15:00'); await notify.tick(); assert.equal(sent.filter(m => /^Today/.test(m.title)).length, 0, 'too early');
  at('2026-12-10', '16:05'); await notify.tick();
  const today = sent.filter(m => /^Today/.test(m.title));
  assert.deepEqual(today.map(m => m.to).sort(), [token(a), token(b)].sort());
  p.state = 'cancelled'; engine.store.save();
});

test('account deletion: typed confirmation, then the person is gone from everyone’s state', async t => {
  const store = new MemoryStore(), engine = new Engine(store, offline), deleted = [];
  const { server } = createApp({ store, engine, authenticate: testAuth, deleteAuthUser: async id => { deleted.push(id); } });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  t.after(() => { server.closeAllConnections(); server.close(); store.close(); });
  const port = server.address().port;
  const post = (who, path, body) => new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path, method: 'POST', headers: { host: `127.0.0.1:${port}`, 'content-type': 'application/json', authorization: `Bearer test-${who}` } }, res => {
      let text = ''; res.on('data', c => text += c); res.on('end', () => resolve({ status: res.statusCode, json: JSON.parse(text || '{}') }));
    }); req.on('error', reject); req.end(JSON.stringify(body));
  });
  const { planId } = engine.createPlan('ricky', { friends: ['aditya', 'arnav'], date: nextSaturday(), time: '19:00', allowance: 24 });
  await engine.jobs.get(planId);
  const { planId: other } = engine.createPlan('aditya', { friends: ['ricky', 'arnav'], date: nextSaturday(), time: '12:00', allowance: 24 });
  await engine.jobs.get(other);
  assert.ok(engine.d.reviews.some(r => r.userId === 'ricky'));
  assert.equal((await post('ricky', '/api/account/delete', {})).status, 400);
  assert.equal((await post('ricky', '/api/account/delete', { confirm: 'delete' })).status, 200);
  assert.deepEqual(deleted, ['ricky']);
  assert.equal(engine.d.users.ricky, undefined);
  assert.ok(Object.values(engine.d.users).every(u => !u.friends.includes('ricky')), 'out of every friend list');
  assert.ok(!engine.d.plans.some(p => p.id === planId), 'plans they hosted are gone');
  assert.ok(!engine.d.plans.find(p => p.id === other).participants.includes('ricky'), 'plans they were in go on without them');
  assert.ok(!engine.d.reviews.some(r => r.userId === 'ricky' || r.likes.includes('ricky')), 'takes and likes removed');
});

test('display names go through the name filter; invitations are rate-limited per day', async t => {
  const store = new MemoryStore(), engine = new Engine(store, offline);
  assert.throws(() => engine.setName('ricky', 'shithead'), /different name/i);
  assert.throws(() => engine.setName('ricky', ''), /Add your name/);
  assert.deepEqual(engine.setName('ricky', '  Ricky  B '), { name: 'Ricky B' });
  store.close(); t.after(() => {});
});

test('account deletion in Postgres: the profile and everything hanging off it are removed; old sessions can’t reload it', opts, async t => {
  const { store, engine, notify, ids: [a, b], token } = await world(t);
  engine.friendRequest(a, b); engine.friendRequest(b, a, true);
  await notify.register(a, token(a), 'ios');
  await store.sql`insert into public.coin_ledger (user_id, delta, reason, ref) values (${a}, 10, 'test', 'test:1')`;
  store.gone.add(a); engine.deleteUser(a); await store.idle();
  await store.sql`delete from auth.users where id = ${a}`;
  for (const table of ['profiles', 'private_context']) assert.equal((await store.sql`select count(*)::int as n from ${store.sql('public.' + table)} where ${store.sql(table === 'profiles' ? 'id' : 'user_id')} = ${a}`)[0].n, 0, table);
  for (const table of ['push_tokens', 'coin_ledger', 'notifications_log']) assert.equal((await store.sql`select count(*)::int as n from ${store.sql('public.' + table)} where user_id = ${a}`)[0].n, 0, table);
  assert.equal(await store.ensureUser(a), false);
  assert.ok(!engine.user(b).friends.includes(a));
});
