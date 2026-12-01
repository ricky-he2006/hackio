import test from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStore } from '../src/store/memory.ts';
import { Engine, COMPANION_COLORS } from '../src/engine/engine.ts';
import { nameProblem, squash } from '../src/engine/names.ts';
import { DEFAULT_ITEMS } from '../src/engine/catalog.ts';

const setup = () => { const store = new MemoryStore(); return { store, engine: new Engine(store, { delay: 0 }) }; };

test('creating a companion: defaults to BMO, hands out starter items, puts on the first background', () => {
  const { engine } = setup();
  const { companion } = engine.setCompanion('ricky', { name: '  ', species: 'bear', color: '#b79cff' });
  assert.equal(companion.name, 'BMO', 'an empty name falls back to the suggested BMO');
  assert.equal(companion.color, '#B79CFF', 'colors are normalized');
  assert.equal(companion.background, 'bg-lavender');
  assert.equal(companion.accessory, null);
  const owned = engine.state('ricky').me.items.map(i => i.itemId).sort();
  assert.deepEqual(owned, DEFAULT_ITEMS.filter(i => i.tier === 'starter').map(i => i.id).sort());
  assert.equal(engine.state('ricky').me.items[0].howEarned, 'Starter item');
  engine.setCompanion('ricky', { name: 'Pip', species: 'frog', color: COMPANION_COLORS[2] });
  assert.equal(engine.user('ricky').items.length, owned.length, 'editing does not hand out starters again');
  assert.equal(engine.user('ricky').companion.name, 'Pip');
});

test('companion input is validated: species, palette colors, names', () => {
  const { engine } = setup();
  assert.throws(() => engine.setCompanion('ricky', { name: 'Pip', species: 'dragon', color: '#B79CFF' }), /species/);
  assert.throws(() => engine.setCompanion('ricky', { name: 'Pip', species: 'bear', color: '#123456' }), /colors/);
  assert.throws(() => engine.setCompanion('ricky', { name: 'Pip the Magnificent Destroyer', species: 'bear', color: '#B79CFF' }), /20 characters/);
  assert.throws(() => engine.setCompanion('ricky', { name: 'f.u.c.k', species: 'bear', color: '#B79CFF' }), /different name/);
  assert.equal(engine.user('ricky').companion, undefined, 'nothing was saved by the failed attempts');
});

test('equipping: only owned items, accessories toggle, backgrounds replace', () => {
  const { engine } = setup();
  assert.throws(() => engine.equip('ricky', 'bg-disco'), /Create your companion/);
  engine.setCompanion('ricky', { name: 'Pip', species: 'bear', color: '#B79CFF' });
  assert.throws(() => engine.equip('ricky', 'acc-beanie'), /don’t have/);
  assert.throws(() => engine.equip('ricky', 'nope'), /don’t have/);
  engine.equip('ricky', 'bg-disco');
  assert.equal(engine.user('ricky').companion.background, 'bg-disco');
  engine.grantItem('ricky', 'acc-beanie', 'achievement', 'Unlocked: 10 climbing sessions');
  engine.equip('ricky', 'acc-beanie');
  assert.equal(engine.user('ricky').companion.accessory, 'acc-beanie');
  engine.equip('ricky', 'acc-beanie');
  assert.equal(engine.user('ricky').companion.accessory, null, 'tapping a worn accessory takes it off');
  assert.equal(engine.state('ricky').me.items.find(i => i.itemId === 'acc-beanie').howEarned, 'Unlocked: 10 climbing sessions', 'personal detail wins over the catalog text');
  assert.equal(engine.grantItem('ricky', 'acc-beanie', 'shop'), false, 'granting twice does nothing');
});

test('companions and items are friends-only: strangers see name and photo, never the companion', () => {
  const { engine } = setup();
  engine.setCompanion('aditya', { name: 'Mochi', species: 'bunny', color: '#F6A8CC' });
  engine.removeFriend('ricky', 'aditya');
  // Aditya is now a friend of friends for Ricky: suggested, but without the companion.
  const suggested = engine.state('ricky').people.find(p => p.id === 'aditya');
  assert.ok(suggested); assert.equal(suggested.companion, null);
  engine.friendRequest('aditya', 'ricky');
  assert.equal(engine.state('ricky').requests.find(r => r.from === 'aditya').fromUser.companion, null, 'requests show no companion');
  assert.equal(engine.invitePreview('ricky', 'aditya').inviter.companion, null, 'invite previews show no companion');
  assert.equal(engine.profile('arnav', 'daniel').friends.find(f => f.id === 'aditya').companion?.name, 'Mochi', 'a mutual friend sees it');
  engine.friendRequest('ricky', 'aditya', true);
  assert.equal(engine.state('ricky').friends.find(f => f.id === 'aditya').companion.name, 'Mochi', 'friends see it');
  assert.deepEqual(engine.profile('ricky', 'aditya').items.map(i => i.itemId).sort(), ['bg-disco', 'bg-lavender'], 'friends see items and how they were earned');
});

test('a friend of a friend appears on a profile without their companion', () => {
  const { engine } = setup();
  const stranger = engine.user('daniel').friends.find(f => f !== 'ricky' && !engine.user('ricky').friends.includes(f));
  assert.ok(stranger, 'the seed has someone Daniel knows and Ricky does not');
  engine.user(stranger).companion = { name: 'Zed', species: 'duck', color: '#FFD666', accent: '#FF6F59', accessory: null, background: null };
  assert.equal(engine.profile('ricky', 'daniel').friends.find(f => f.id === stranger).companion, null);
});

test('companion names can be reported by friends and plan members only', () => {
  const { engine } = setup();
  assert.throws(() => engine.report('ricky', { targetType: 'companion_name', targetId: 'aditya' }), /Not found/, 'no companion yet');
  engine.setCompanion('aditya', { name: 'Mochi', species: 'bunny', color: '#F6A8CC' });
  assert.equal(engine.report('ricky', { targetType: 'companion_name', targetId: 'aditya', reason: 'rude' }).ok, true);
  const stranger = Object.keys(engine.d.users).find(x => x !== 'ricky' && !engine.user('ricky').friends.includes(x));
  engine.user(stranger).companion = { name: 'Zed', species: 'duck', color: '#FFD666', accent: '#FF6F59', accessory: null, background: null };
  assert.throws(() => engine.report('ricky', { targetType: 'companion_name', targetId: stranger }), /Not found/);
});

test('name filter: plain names pass; slurs, sexual terms, links, emoji, and look-alike tricks do not', () => {
  for (const ok of ['BMO', 'Pip', 'Mochi', 'Señor Frog', 'Ana-Lu', "D'Artagnan", 'Zoë', '小龙', 'R2 D2', 'Grape', 'Peacock', 'Dickens', 'Spice', 'Raccoon'])
    assert.equal(nameProblem(ok), null, ok);
  for (const bad of ['fuck', 'F U C K', 'sh1t', 'b!tch', 'nazi', 'xXcuntXx', 'dick', 'cock', 'pip.com', 'www.pip', '✨Pip✨', 'Pip 🐸', '-pip', ''])
    assert.notEqual(nameProblem(bad), null, bad);
  assert.match(nameProblem('a'.repeat(21)), /20 characters/);
  assert.equal(squash('Sh!7'), 'shit');
});
