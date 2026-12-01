import test from 'node:test';
import assert from 'node:assert/strict';
import { barSizes, checkinCoins, periodStart, rewardOptions, segments, streak } from '../src/rewards/logic.ts';

const habit = (over = {}) => ({ id: 'h', name: 'Climbing', target: 2, period: 'week', createdAt: '2026-10-01T00:00:00Z', ...over });
const done = (...days) => days.map(day => ({ habitId: 'h', day, kind: 'done' }));

test('weeks start Monday, months on the 1st', () => {
  assert.equal(periodStart('2026-12-05', 'week'), '2026-11-30');
  assert.equal(periodStart('2026-11-30', 'week'), '2026-11-30');
  assert.equal(periodStart('2026-12-05', 'month'), '2026-12-01');
});

test('streaks count check-ins across unbroken periods; the open period never breaks the run', () => {
  // Climbing 2x a week for the three weeks before this one: streak 6 (the mock's number).
  const cs = done('2026-11-09', '2026-11-11', '2026-11-16', '2026-11-18', '2026-11-23', '2026-11-26');
  assert.equal(streak(habit(), cs, '2026-12-01').count, 6, 'nothing yet this week, still 6');
  assert.equal(streak(habit(), [...cs, ...done('2026-12-01')], '2026-12-01').count, 7, 'this week adds as it fills');
  assert.equal(streak(habit(), [], '2026-12-01').count, 0);
  assert.equal(streak(habit({ target: 4 }), done('2026-11-30', '2026-12-01'), '2026-12-01').count, 2);
});

test('freezes cover up to two missed periods a month; a third breaks the streak', () => {
  const h = habit({ target: 1, period: 'week', createdAt: '2026-08-01T00:00:00Z' });
  // Weekly check-ins, with the week of Nov 16 missed: one freeze covers it.
  const one = done('2026-11-02', '2026-11-09', '2026-11-23', '2026-11-30');
  assert.equal(streak(h, one, '2026-12-01').count, 4);
  // Two missed weeks in November: both covered.
  assert.equal(streak(h, done('2026-11-02', '2026-11-23', '2026-11-30'), '2026-12-01').count, 3);
  // Three missed weeks in November: the run breaks at the third.
  assert.equal(streak(h, done('2026-10-26', '2026-11-30'), '2026-12-01').count, 1);
});

test('bars are sized to the person’s habits; segments only show full when full', () => {
  assert.deepEqual(barSizes([habit({ target: 2 }), habit({ target: 4 }), habit({ target: 2, period: 'month' })]), { week: 6, month: 28 });
  assert.deepEqual(barSizes([]), { week: 3, month: 10 }, 'small floors, so a new person still has a bar');
  assert.equal(segments(5, 7, 7), 5); assert.equal(segments(6, 7, 7), 6); assert.equal(segments(7, 7, 7), 7);
  assert.equal(segments(5, 6, 7), 5, 'rounded down, never shows 7 of 7 early');
  assert.equal(segments(18, 30, 30), 18);
});

test('coins: 10 per check-in, half past the target, +10 per friend along', () => {
  assert.equal(checkinCoins(0, 2, 0), 10);
  assert.equal(checkinCoins(2, 2, 0), 5);
  assert.equal(checkinCoins(0, 2, 2), 30, 'climbing with Aditya and Arnav: +30, as in the mock');
});

test('reward options: three unowned shop items, reasons from the person’s own habits and taste', () => {
  const items = [
    { id: 'cap', name: 'Ball cap', kind: 'accessory', tier: 'shop', rarity: 'common', art: { accessory: 'cap' } },
    { id: 'cans', name: 'Headphones', kind: 'accessory', tier: 'shop', rarity: 'uncommon', art: { accessory: 'headphones' } },
    { id: 'shades', name: 'Shades', kind: 'accessory', tier: 'shop', rarity: 'common', art: { accessory: 'shades' } },
    { id: 'gold', name: 'Gold', kind: 'accessory', tier: 'shop', rarity: 'rare', art: { accessory: 'headphones' } },
    { id: 'owned', name: 'Owned', kind: 'accessory', tier: 'shop', rarity: 'common', art: { accessory: 'cap' } },
    { id: 'ach', name: 'Achievement', kind: 'accessory', tier: 'achievement', rarity: null, art: { accessory: 'beanie' } },
  ];
  const opts = rewardOptions(items, new Set(['owned']), ['Guitar practice', 'Climbing'], 'week', 1);
  assert.equal(opts.length, 3);
  assert.ok(!opts.some(o => ['owned', 'ach', 'gold'].includes(o.itemId)), 'not owned, not achievement-only, no rares weekly');
  assert.equal(opts.find(o => o.itemId === 'cans').why, 'You’re into guitar practice');
  assert.equal(opts.find(o => o.itemId === 'cap').why, 'You’re into climbing');
  assert.ok(rewardOptions(items, new Set(), [], 'month', 1).every(o => o.itemId !== 'cap' && o.itemId !== 'shades'), 'monthly skips commons');
});

test('reward options vary: never two of the same kind when others are available', () => {
  const items = ['red', 'tour', 'party'].map(id => ({ id, name: id, kind: 'accessory', tier: 'shop', rarity: 'common', art: { accessory: 'cap' } }))
    .concat([{ id: 'cans', name: 'cans', kind: 'accessory', tier: 'shop', rarity: 'uncommon', art: { accessory: 'headphones' } }, { id: 'beanie', name: 'beanie', kind: 'accessory', tier: 'shop', rarity: 'uncommon', art: { accessory: 'beanie' } }]);
  const opts = rewardOptions(items, new Set(), ['Climbing', 'Guitar practice'], 'week', 3);
  assert.deepEqual(opts.map(o => o.itemId).filter(id => ['red', 'tour', 'party'].includes(id)).length, 1, 'one cap');
  assert.ok(opts.some(o => o.itemId === 'cans'), 'guitar brings headphones');
});
