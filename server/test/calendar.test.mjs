import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { MemoryStore } from '../src/store/memory.ts';
import { Engine, nextSaturday } from '../src/engine/engine.ts';
import { createApp } from '../src/app.ts';
import { testAuth, login } from './helpers.mjs';
import { MemoryCalendarRepo } from '../src/calendar/repo.ts';
import { CalendarService, instant, local, toBlocks } from '../src/calendar/service.ts';

const HOUR = 3600_000, DAY = 24 * HOUR;
const offline = { delay: 0, search: async () => ({ status: 'unavailable', summary: '', sources: [], checkedAt: null }) };
function setup({ fetcher, now, webhookUrl } = {}) {
  const store = new MemoryStore(), engine = new Engine(store, offline), repo = new MemoryCalendarRepo();
  const calendar = new CalendarService(repo, engine, { fetcher, now, stateSecret: randomBytes(32), webhookUrl });
  return { store, engine, repo, calendar };
}
const plan = async (engine, input = {}) => {
  const { planId } = engine.createPlan('ricky', { friends: ['aditya', 'arnav'], date: nextSaturday(), time: '19:00', allowance: 24, ...input });
  await engine.jobs.get(planId); return engine.d.plans.find(p => p.id === planId);
};

/** A fake Google Calendar: records calls, holds events in memory. */
function fakeGoogle({ scope = 'https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.freebusy', events = [] } = {}) {
  const calls = [], store = new Map(events.map(e => [e.id, e])); let n = 0;
  const fetcher = async (url, init = {}) => {
    const method = init.method || 'GET', body = init.body && typeof init.body === 'string' && init.body.startsWith('{') ? JSON.parse(init.body) : init.body;
    calls.push({ method, url, body });
    const json = (b, status = 200) => new Response(JSON.stringify(b), { status });
    if (url.includes('oauth2.googleapis.com/token')) return json({ access_token: 'at', refresh_token: 'rt', expires_in: 3600, scope });
    if (url.includes('/events/watch')) return json({ id: body.id, resourceId: 'res-1', expiration: String(Date.now() + 7 * DAY) });
    if (url.includes('/channels/stop')) return new Response(null, { status: 204 });
    const m = url.match(/\/calendars\/primary\/events(?:\/([^?]+))?/);
    if (m && method === 'GET') return json({ items: [...store.values()] });
    if (m && method === 'POST') { const id = `ev${++n}`; store.set(id, { ...body, id }); return json({ ...body, id }); }
    if (m && method === 'PATCH') { const id = decodeURIComponent(m[1]); if (!store.has(id)) return new Response('', { status: 404 }); store.set(id, { ...store.get(id), ...body }); return json(store.get(id)); }
    if (m && method === 'DELETE') { store.delete(decodeURIComponent(m[1])); return new Response(null, { status: 204 }); }
    return new Response('nope', { status: 500 });
  };
  return { fetcher, calls, store };
}
const withGoogleEnv = async fn => {
  const env = { ...process.env };
  Object.assign(process.env, { GOOGLE_CALENDAR_CLIENT_ID: 'cid', GOOGLE_CALENDAR_CLIENT_SECRET: 'sec', GOOGLE_CALENDAR_REDIRECT_URI: 'https://api.example/api/calendar/google/callback' });
  try { return await fn(); } finally { process.env = env; }
};
const connect = async (calendar, userId) => calendar.googleCallback('code', new URL(calendar.googleStart(userId).url).searchParams.get('state'));

test('local times: instants round-trip in New York time, across daylight saving', () => {
  assert.deepEqual(local(instant('2026-12-05', '19:00')), { date: '2026-12-05', time: '19:00' });
  assert.deepEqual(local(instant('2026-07-04', '09:30')), { date: '2026-07-04', time: '09:30' });
  assert.equal(instant('2026-12-05', '19:00'), '2026-12-06T00:00:00.000Z');
  assert.equal(instant('2026-07-04', '19:00'), '2026-07-04T23:00:00.000Z');
  const blocks = toBlocks([
    { source: 'apple', externalId: 'a', start: instant('2026-12-05', '22:00'), end: instant('2026-12-07', '09:00'), allDay: false, title: null },
    { source: 'apple', externalId: 'b', start: '2026-12-08T05:00:00.000Z', end: '2026-12-09T05:00:00.000Z', allDay: true, title: null },
  ]);
  assert.deepEqual(blocks, [{ date: '2026-12-05', start: '22:00', end: '23:59' }, { date: '2026-12-06', start: '00:00', end: '23:59' }, { date: '2026-12-07', start: '00:00', end: '09:00' }], 'multi-day split, all-day ignored');
});

test('Apple Calendar: the phone sends times only; agents plan around them; nonsense is dropped', async () => {
  const { engine, repo, calendar } = setup();
  const sat = nextSaturday();
  const r = await calendar.uploadApple('aditya', [
    { id: 'x1', start: instant(sat, '18:30'), end: instant(sat, '20:30'), title: 'Therapy' },
    { id: 'bad', start: 'yesterday', end: 'tomorrow' },
    { id: 'backwards', start: instant(sat, '12:00'), end: instant(sat, '11:00') },
  ]);
  assert.equal(r.saved, 1);
  assert.equal(repo.raw('aditya').events[0].title, null, 'titles never leave the phone');
  assert.ok(engine.busy('aditya').some(b => b.date === sat && b.start === '18:30'), 'the engine sees the busy time');
  const p = await plan(engine);
  assert.equal(p.state, 'awaiting_approval');
  assert.ok(p.option.time >= '20:30' || p.option.time < '17:30', `negotiation moved off the busy slot (got ${p.option.time})`);
  assert.ok(!JSON.stringify(engine.planView(p, 'ricky')).includes('Therapy'));
  await assert.rejects(calendar.uploadApple('aditya', 'nope'), /at most/);
});

test('Google: connecting needs exactly events + free/busy; busy times skip free, declined, and Disco’s own events', async () => withGoogleEnv(async () => {
  const sat = nextSaturday();
  const g = fakeGoogle({ events: [
    { id: 'busy', summary: 'Brunch w/ roommates', start: { dateTime: instant(sat, '11:00') }, end: { dateTime: instant(sat, '12:00') } },
    { id: 'free', summary: 'Reminder', transparency: 'transparent', start: { dateTime: instant(sat, '13:00') }, end: { dateTime: instant(sat, '14:00') } },
    { id: 'declined', summary: 'Meeting', attendees: [{ self: true, responseStatus: 'declined' }], start: { dateTime: instant(sat, '15:00') }, end: { dateTime: instant(sat, '16:00') } },
    { id: 'ours', summary: 'Proposed: x', extendedProperties: { private: { disco: '1' } }, start: { dateTime: instant(sat, '17:00') }, end: { dateTime: instant(sat, '18:00') } },
  ] });
  const { repo, calendar, engine } = setup({ fetcher: g.fetcher });
  const { url } = calendar.googleStart('ricky');
  const q = new URL(url).searchParams;
  assert.equal(q.get('scope'), 'https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.freebusy');
  assert.equal(q.get('access_type'), 'offline');
  assert.equal(await calendar.googleCallback('code', q.get('state')), 'disco://adventures?google=connected');
  const evs = repo.raw('ricky').events;
  assert.deepEqual(evs.map(e => e.externalId), ['busy']);
  assert.equal(evs[0].title, 'Brunch w/ roommates', 'the owner sees their own titles');
  assert.ok(engine.busy('ricky').some(b => b.date === sat && b.start === '11:00'));
  assert.equal(JSON.parse(repo.raw('ricky').connections[0].secret).refreshToken, 'rt');
  assert.equal(await calendar.googleCallback('code', 'forged'), 'disco://adventures?google=error');
  const narrow = fakeGoogle({ scope: 'https://www.googleapis.com/auth/calendar.events' });
  const s2 = setup({ fetcher: narrow.fetcher });
  assert.equal(await connect(s2.calendar, 'ricky'), 'disco://adventures?google=error', 'a partial grant is refused');
}));

test('Google holds follow the plan: tentative “Proposed:” while proposed, confirmed when everyone is in, removed when cancelled', async () => withGoogleEnv(async () => {
  const g = fakeGoogle();
  const { engine, calendar, repo } = setup({ fetcher: g.fetcher });
  await connect(calendar, 'ricky'); await connect(calendar, 'aditya');
  const p = await plan(engine);
  await calendar.reconcile('ricky'); await calendar.reconcile('aditya');
  const [hold] = [...g.store.values()];
  assert.equal(g.store.size, 1, 'only the host has a hold before anything is sent');
  assert.equal(hold.status, 'tentative'); assert.equal(hold.summary, `Proposed: ${p.title}`); assert.equal(hold.extendedProperties.private.disco, '1');
  assert.equal(hold.start.timeZone, 'America/New_York');
  engine.approve('ricky', p.id, p.revision);
  await calendar.reconcile('aditya');
  assert.equal(g.store.size, 2, 'the invitee’s companion adds a tentative hold on their calendar');
  engine.rsvp('aditya', p.id, 'in'); engine.rsvp('arnav', p.id, 'in');
  assert.equal(p.state, 'confirmed');
  await calendar.reconcile('ricky'); await calendar.reconcile('aditya');
  assert.ok([...g.store.values()].every(e => e.status === 'confirmed' && e.summary === p.title), 'confirmed events lose the "Proposed:" prefix');
  engine.cancel('ricky', p.id);
  await calendar.reconcile('ricky'); await calendar.reconcile('aditya');
  assert.equal(g.store.size, 0, 'cancelled: holds removed everywhere');
  assert.equal(repo.raw('ricky').writes.length, 0);
  // A decline takes the hold off the decliner's calendar only.
  const p2 = await plan(engine);
  engine.approve('ricky', p2.id, p2.revision);
  await calendar.reconcile('ricky'); await calendar.reconcile('aditya');
  engine.rsvp('aditya', p2.id, 'out');
  await calendar.reconcile('aditya'); await calendar.reconcile('ricky');
  assert.equal(repo.raw('aditya').writes.length, 0); assert.equal(repo.raw('ricky').writes.length, 1);
  await calendar.disconnect('ricky', 'google');
  assert.equal(g.store.size, 0, 'disconnecting takes Disco’s holds back off');
}));

test('Google push: a channel is created and renewed; only our channel token triggers a sync', async () => withGoogleEnv(async () => {
  const g = fakeGoogle(); let t = Date.now();
  const { calendar, repo } = setup({ fetcher: g.fetcher, now: () => t, webhookUrl: 'https://api.example/api/calendar/google/webhook' });
  await connect(calendar, 'ricky');
  const watch = repo.raw('ricky').connections[0].watch;
  assert.ok(watch?.id && watch.resourceId === 'res-1');
  const token = g.calls.find(c => c.url.includes('/events/watch')).body.token;
  const syncs = () => g.calls.filter(c => c.method === 'GET' && c.url.includes('/events?')).length, before = syncs();
  assert.equal(await calendar.webhook({ 'x-goog-channel-token': token, 'x-goog-resource-state': 'exists' }), true);
  await new Promise(r => setTimeout(r, 10));
  assert.equal(syncs(), before + 1);
  assert.equal(await calendar.webhook({ 'x-goog-channel-token': 'ricky.forged' }), false);
  assert.equal(await calendar.webhook({}), false);
  t += 6.5 * DAY; await calendar.tick();
  assert.equal(g.calls.filter(c => c.url.includes('/channels/stop')).length, 1, 'the old channel is stopped');
  assert.notEqual(repo.raw('ricky').connections[0].watch.id, watch.id, 'and a new one made before it lapsed');
}));

test('holds expire after the person’s chosen time: proposals are withdrawn, invitations go back to the host', async () => {
  const { engine } = setup();
  engine.settings('ricky', { holdExpiryHours: 12 });
  assert.throws(() => engine.settings('ricky', { holdExpiryHours: 2 }), /6 hours to 7 days/);
  const p = await plan(engine);
  assert.ok(Math.abs(Date.parse(p.proposalExpiresAt) - (Date.now() + 12 * HOUR)) < 5000);
  p.proposalExpiresAt = new Date(Date.now() - 1000).toISOString(); engine.expireInvites();
  assert.equal(p.state, 'cancelled'); assert.match(engine.user('ricky').threads[p.id].messages.at(-1).text, /wasn’t approved in time\. Nothing was sent/);
  const q = await plan(engine);
  engine.approve('ricky', q.id, q.revision);
  assert.ok(Math.abs(Date.parse(q.expiresAt) - (Date.now() + 12 * HOUR)) < 5000, 'invitations use the host’s setting');
  q.expiresAt = new Date(Date.now() - 1000).toISOString(); engine.expireInvites();
  assert.equal(q.state, 'needs_decision');
});

test('before sending: add a friend (re-checked privately) or remove one; suggestions are coarse and need a reason', async () => {
  const { engine } = setup();
  const p = await plan(engine, { friends: ['aditya'] });
  const place = p.option.place.id;
  engine.settings('arnav', { start: '17:00', end: '23:30', budget: 60 });
  engine.savePlace('arnav', place);
  const sugg = engine.planView(p, 'ricky').suggestedInvitees;
  const arnav = sugg.find(s => s.user.id === 'arnav');
  assert.ok(arnav, 'a free friend who saved the spot is suggested');
  assert.match(arnav.reason, /^Free (Sat|Sun|Mon|Tue|Wed|Thu|Fri) · saved this spot$/);
  assert.ok(!sugg.some(s => engine.user(s.user.id).fictional), 'demo people are never suggested');
  assert.ok(!JSON.stringify(sugg).match(/budget|dietary|start|end/), 'no private values in suggestions');
  assert.deepEqual(engine.planView(p, 'aditya').suggestedInvitees, [], 'only the host sees suggestions');
  engine.addInvitee('ricky', p.id, 'arnav'); await engine.jobs.get(p.id);
  assert.deepEqual(p.participants, ['ricky', 'aditya', 'arnav']); assert.equal(p.state, 'awaiting_approval');
  const before = p.revision;
  engine.removeInvitee('ricky', p.id, 'arnav');
  assert.deepEqual(p.participants, ['ricky', 'aditya']); assert.ok(p.revision > before, 'a stale approval can’t send the old guest list');
  assert.throws(() => engine.removeInvitee('ricky', p.id, 'aditya'), /only you/);
  assert.throws(() => engine.addInvitee('ricky', p.id, 'demo_001'), /uses Disco/);
  engine.approve('ricky', p.id, p.revision);
  assert.throws(() => engine.addInvitee('ricky', p.id, 'arnav'), /already went out/);
  assert.deepEqual(engine.planView(p, 'ricky').suggestedInvitees, [], 'no suggestions once sent');
});

test('conflicts are flagged when someone has another plan at the same time', async () => {
  const { engine } = setup();
  const a = await plan(engine, { friends: ['aditya'] });
  engine.approve('ricky', a.id, a.revision);
  const { planId } = engine.createPlan('ricky', { friends: ['arnav'], date: a.option.date, time: a.option.time, allowance: 24 });
  const b = engine.d.plans.find(x => x.id === planId);
  await engine.jobs.get(b.id);
  // The host's own sent plan blocks that time, so the negotiation moves or gets stuck; force the same slot to check the flag.
  b.option = { ...a.option }; b.state = 'awaiting_approval';
  assert.deepEqual(engine.planView(b, 'ricky').conflicts.map(c => c.id), [a.id]);
  assert.deepEqual(engine.planView(a, 'ricky').conflicts.map(c => c.id), [b.id]);
});

test('guests not on Disco: the host gets a link; the page shows only the invite; replies reach the host', async t => {
  const { store, engine, calendar } = setup();
  const p = await plan(engine);
  const { token, guest } = engine.addGuest('ricky', p.id, '<b>Sam</b>');
  assert.equal(guest.name, 'bSam/b', 'angle brackets dropped from the name');
  const { server } = createApp({ store, engine, authenticate: testAuth, calendar });
  await new Promise(r => server.listen(0, '127.0.0.1', r)); t.after(() => { server.closeAllConnections(); server.close(); });
  const base = `http://127.0.0.1:${server.address().port}`;
  let res = await fetch(`${base}/rsvp/${token}`);
  assert.match(res.headers.get('content-security-policy'), /default-src 'none'/); assert.equal(res.headers.get('x-robots-tag'), 'noindex');
  let html = await res.text();
  assert.match(html, /hasn’t been sent yet/); assert.doesNotMatch(html, /<button/);
  assert.doesNotMatch(html, /Aditya|Arnav/, 'other guests’ names are not shown');
  engine.approve('ricky', p.id, p.revision);
  html = await (await fetch(`${base}/rsvp/${token}`)).text();
  assert.match(html, /Ricky invited you and 2 others/); assert.match(html, /I’m in/);
  res = await fetch(`${base}/rsvp/${token}`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'r=in' });
  assert.match(await res.text(), /You’re in/);
  assert.equal(p.guests[0].rsvp, 'in'); assert.match(engine.user('ricky').threads[p.id].messages.at(-1).text, /replied by link: they’re in/);
  assert.deepEqual(engine.planView(p, 'aditya').guests.map(g => g.rsvp), ['in'], 'invitees see guests who said yes');
  assert.match(await (await fetch(`${base}/rsvp/not-a-token`)).text(), /isn’t valid/);
  const add = await fetch(`${base}/api/plans/guest`, { method: 'POST', headers: { authorization: `Bearer ${login('ricky').token}`, 'content-type': 'application/json' }, body: JSON.stringify({ planId: p.id, name: 'Jo' }) });
  assert.match((await add.json()).link, /\/rsvp\/[A-Za-z0-9_-]{24}$/);
  const other = await fetch(`${base}/api/plans/guest`, { method: 'POST', headers: { authorization: `Bearer ${login('aditya').token}`, 'content-type': 'application/json' }, body: JSON.stringify({ planId: p.id, name: 'Jo' }) });
  assert.equal(other.status, 404, 'only the host adds guests');
});

test('the week view: the owner’s events and holds; a review list for what needs them', async () => {
  const { engine, calendar } = setup();
  const sat = nextSaturday();
  await calendar.uploadApple('ricky', [{ id: 'x', start: instant(sat, '10:00'), end: instant(sat, '10:30') }]);
  const p = await plan(engine);
  const w = await calendar.week('ricky', sat);
  assert.equal(w.start, sat);
  assert.ok(w.events.some(e => e.source === 'apple' && e.title === null));
  const h = w.holds.find(x => x.planId === p.id);
  assert.equal(h.kind, 'proposed'); assert.deepEqual(h.others.sort(), ['Aditya', 'Arnav']);
  assert.deepEqual(w.review, [p.id]);
  assert.deepEqual((await calendar.week('aditya', sat)).holds, [], 'invitees see nothing before it is sent');
  engine.approve('ricky', p.id, p.revision);
  assert.deepEqual((await calendar.week('aditya', sat)).review, [p.id], 'then it waits for their answer');
});

test('habit time: free 90-minute slots in your usual hours, never over busy times, after a plan when there is one', async () => {
  const sat = nextSaturday(), t0 = Date.parse(instant(sat, '06:00')) - 2 * DAY;
  const { engine, calendar } = setup({ now: () => t0 });
  engine.settings('ricky', { days: ['Saturday', 'Sunday'], start: '12:00', end: '22:00' });
  calendar.habitsFor = async () => [{ id: 'h1', name: 'Guitar practice', remaining: 1, period: 'week' }, { id: 'h2', name: 'Climbing', remaining: 1, period: 'week' }];
  await calendar.uploadApple('ricky', [{ id: 'busy', start: instant(sat, '12:00'), end: instant(sat, '14:00') }]);
  const p = await plan(engine, { friends: ['aditya'], time: '15:00' });
  const monday = new Date(Date.parse(`${sat}T12:00:00Z`) - 5 * DAY).toISOString().slice(0, 10);
  const w = await calendar.week('ricky', monday);
  const habits = w.holds.filter(h => h.kind === 'habit');
  assert.equal(habits.length, 2);
  const busy = [[Date.parse(instant(sat, '12:00')), Date.parse(instant(sat, '14:00'))], ...w.holds.filter(h => h.kind !== 'habit').map(h => [Date.parse(h.start), Date.parse(h.end)])];
  for (const h of habits) {
    assert.ok(busy.every(([a, b]) => !(Date.parse(h.start) - 30 * 60_000 < b && a < Date.parse(h.end) + 30 * 60_000)), `${h.title} keeps half an hour from busy times`);
    assert.equal(Date.parse(h.end) - Date.parse(h.start), 90 * 60_000);
    assert.ok(['Saturday', 'Sunday'].includes(new Date(h.start).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'America/New_York' })), 'on a usual day');
  }
  assert.ok(Date.parse(habits[0].start) >= Date.parse(habits[1].end) || Date.parse(habits[1].start) >= Date.parse(habits[0].end), 'two habits don’t overlap each other');
  if (p.state === 'awaiting_approval' && p.option.date === sat) assert.ok(habits.some(h => /^after /.test(h.note)), 'one follows the plan');
});

test('month view: up to six weeks in one call, plans anywhere in it; habit suggestions stay a this-week thing', async () => {
  const sat = nextSaturday(), t0 = Date.parse(instant(sat, '06:00')) - 2 * DAY;
  const { engine, calendar } = setup({ now: () => t0 });
  engine.settings('ricky', { days: ['Saturday', 'Sunday'], start: '12:00', end: '22:00' });
  calendar.habitsFor = async () => [{ id: 'h1', name: 'Guitar practice', remaining: 1, period: 'week' }];
  const p = await plan(engine, { friends: ['aditya'], time: '15:00' });
  const early = new Date(Date.parse(`${sat}T12:00:00Z`) - 26 * DAY).toISOString().slice(0, 10);
  assert.deepEqual((await calendar.week('ricky', early)).holds, [], 'a single week from then does not reach the plan');
  const month = await calendar.week('ricky', early, '35');
  assert.deepEqual(month.holds.map(h => h.planId), [p.id], 'five weeks does, with no habit suggestions');
  for (const bad of ['0', '43', 'x', '7.5']) assert.deepEqual((await calendar.week('ricky', early, bad)).holds, [], `days=${bad} falls back to a week`);
});
