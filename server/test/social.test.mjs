import test from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStore } from '../src/store/memory.ts';
import { Engine } from '../src/engine/engine.ts';

const setup = () => { const store = new MemoryStore(); return { store, engine: new Engine(store, { delay: 0 }) }; };

test('people suggestions are friends of friends only, never the whole user base', () => {
  const { engine } = setup();
  const people = engine.state('ricky').people;
  const friends = new Set(engine.user('ricky').friends);
  assert.ok(people.length > 0, 'the seed has friends of friends');
  for (const p of people) {
    assert.ok(!friends.has(p.id) && p.id !== 'ricky');
    assert.ok(engine.user(p.id).friends.some(f => friends.has(f)), `${p.id} shares a friend`);
    assert.ok(p.mutual.length > 0);
  }
  const strangers = Object.values(engine.d.users).filter(u => u.id !== 'ricky' && !friends.has(u.id) && !u.friends.some(f => friends.has(f)));
  for (const s of strangers) assert.ok(!people.some(p => p.id === s.id), `${s.id} has no mutual friend and stays hidden`);
});

test('removing a friend ends visibility both ways', () => {
  const { engine } = setup();
  const take = engine.d.reviews.find(r => r.userId === 'aditya');
  assert.ok(engine.state('ricky').feed.some(r => r.id === take.id));
  engine.removeFriend('ricky', 'aditya');
  assert.ok(!engine.user('aditya').friends.includes('ricky'));
  assert.ok(!engine.state('ricky').feed.some(r => r.userId === 'aditya'), 'their takes leave your feed');
  assert.ok(!engine.state('aditya').feed.some(r => r.userId === 'ricky'), 'and yours leave theirs');
  assert.throws(() => engine.profile('ricky', 'aditya'), /friends only/);
  assert.throws(() => engine.removeFriend('ricky', 'aditya'), /not friends/);
});

test('blocking is silent, mutual in effect, and stops requests and invites', () => {
  const { engine } = setup();
  engine.friendRequest('aditya', 'demo_001');
  engine.block('ricky', 'aditya');
  assert.ok(!engine.user('ricky').friends.includes('aditya') && !engine.user('aditya').friends.includes('ricky'), 'friendship ends both ways');
  assert.deepEqual(engine.state('ricky').blocked.map(u => u.id), ['aditya'], 'the blocker can see who they blocked');
  assert.equal(engine.state('aditya').blocked.length, 0, 'the blocked person is never told');
  assert.ok(!engine.state('aditya').people.some(p => p.id === 'ricky'), 'the blocker never shows up in their suggestions');
  assert.ok(!engine.state('ricky').people.some(p => p.id === 'aditya'), 'nor the other way round');
  assert.throws(() => engine.friendRequest('aditya', 'ricky'), /Choose a person/, 'they cannot send a request');
  assert.throws(() => engine.friendRequest('ricky', 'aditya'), /Choose a person/, 'the blocker must unblock first');
  assert.deepEqual(engine.invitePreview('aditya', 'ricky'), { inviter: null, status: 'unknown' }, 'an invite link reads like an unknown person');
  assert.ok(engine.d.requests.some(r => r.from === 'aditya' && r.to === 'demo_001'), 'unrelated requests are untouched');
  engine.unblock('ricky', 'aditya');
  assert.equal(engine.friendRequest('aditya', 'ricky').ok, true, 'after unblocking they can connect again');
  assert.throws(() => engine.unblock('ricky', 'aditya'), /haven’t blocked/);
});

test('blocking clears pending requests either way and drops proactive allowlists', () => {
  const { engine } = setup();
  engine.removeFriend('ricky', 'arnav');
  engine.friendRequest('arnav', 'ricky');
  engine.proactiveSettings('daniel', { allowedFriends: ['ricky'] });
  engine.block('daniel', 'ricky');
  assert.ok(!engine.user('daniel').proactive.allowedFriends.includes('ricky'));
  engine.block('ricky', 'arnav');
  assert.ok(!engine.d.requests.some(r => (r.from === 'arnav' && r.to === 'ricky') || (r.from === 'ricky' && r.to === 'arnav')));
});

test('reports: only what you can see, never your own, rate limited, with the owner recorded', () => {
  const { engine } = setup();
  const friendTake = engine.d.reviews.find(r => r.userId === 'aditya');
  const strangerTake = engine.d.reviews.find(r => !engine.user('ricky').friends.includes(r.userId) && r.userId !== 'ricky');
  const own = engine.d.reviews.find(r => r.userId === 'ricky') || engine.review('ricky', { placeId: friendTake.placeId, rating: 7, quote: 'mine' });
  assert.equal(engine.report('ricky', { targetType: 'take', targetId: friendTake.id, reason: 'spam' }).ok, true);
  const saved = engine.d.reports.at(-1);
  assert.equal(saved.targetUserId, 'aditya'); assert.equal(saved.by, 'ricky'); assert.equal(saved.reason, 'spam');
  assert.throws(() => engine.report('ricky', { targetType: 'take', targetId: strangerTake.id }), /Not found/, 'a take you cannot see cannot be reported (or probed)');
  assert.throws(() => engine.report('ricky', { targetType: 'take', targetId: own.id }), /your own/);
  assert.throws(() => engine.report('ricky', { targetType: 'photo', targetId: friendTake.id }), /Not found/, 'no photo on that take');
  assert.throws(() => engine.report('ricky', { targetType: 'username', targetId: 'demo_031' }), /Not found/, 'only people you can see');
  assert.equal(engine.report('ricky', { targetType: 'username', targetId: 'arnav' }).ok, true);
  assert.throws(() => engine.report('ricky', { targetType: 'nonsense', targetId: 'x' }), /what you are reporting/);
  for (let i = 0; i < 18; i++) engine.report('ricky', { targetType: 'take', targetId: friendTake.id });
  assert.throws(() => engine.report('ricky', { targetType: 'take', targetId: friendTake.id }), /a lot of reports/);
});
