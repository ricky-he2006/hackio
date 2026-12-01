import { expect, test } from '@jest/globals';
import type { Plan } from '@/api/types';
import { ago, canPlan, dparts, group, hoursLabel, names, planRoute, shortGap, sortedItems, status, stops, t12, typeTag } from './format';
import { font } from '@/theme';

const place = (category: string, extra = {}) => ({ id: 'p', name: 'Spot', category, ...extra });
const plan = (over: Partial<Plan>): Plan => ({
  id: 'x', title: 't', state: 'negotiating', hostId: 'me', isHost: true, canRsvp: false, rsvps: {}, participants: [], option: { date: '2026-12-05', time: '19:00', allowance: 25, place: place('restaurant') },
  candidates: [], round: 1, revision: 1, log: [], history: [], warnings: [], why: [], mode: 'local', nightRatings: [], stopSaves: {}, ...over,
});

test('groups and type tags match the web app', () => {
  expect(group(place('cafe'))).toBe('Eat & Drink');
  expect(group(place('cinema'))).toBe('Live Events');
  expect(group(place('Music'))).toBe('Music');
  expect(group(place('park'))).toBe('Places');
  expect(typeTag(place('coffee'))[0]).toBe('Café');
  expect(typeTag(place('pub'))[0]).toBe('Bar');
  expect(typeTag(place('dog_park'))[0]).toBe('Dog park');
});

test('time and date formatting', () => {
  expect(t12('19:00')).toBe('7:00 pm');
  expect(t12('09:30', false)).toBe('9:30');
  expect(dparts('2026-12-05')).toMatchObject({ w: 'SAT', d: 5, m: 'DEC', long: 'Saturday' });
  expect(hoursLabel({ ...place('cafe'), hours: 'Mo-Su 08:00-22:00' }, 6)).toBe('Open Sat 8am–10pm');
  expect(names(['A', 'B', 'C'])).toBe('A, B and C');
  expect(shortGap('Opening hours not listed')).toBe('hours');
  expect(ago('2026-11-29', Date.parse('2026-11-30T15:00:00'))).toBe('Yesterday');
});

test('plan status, routing, and stops', () => {
  expect(status(plan({ state: 'awaiting_approval' })).key).toBe('ok');
  expect(status(plan({ state: 'confirmed' })).label).toBe('Confirmed');
  expect(status(plan({ isHost: false, canRsvp: true, myRsvp: 'pending', state: 'invited' })).key).toBe('ok');
  expect(planRoute(plan({ state: 'awaiting_approval', hasPendingChange: true }))).toBe('changed');
  expect(planRoute(plan({ isHost: false, state: 'invited' }))).toBe('invite');
  expect(stops(plan({}).option).map(s => s.label)).toEqual(['Dinner at Spot']);
  expect(sortedItems(plan({ resolved: ['budget'] }))[0]).toBe('Brought the cost down to fit everyone');
});

test('display fonts pick the optical-size instance nearest the text size', () => {
  expect(font('display', 800, 30)).toEqual({ fontFamily: 'Bricolage-800-30' });
  expect(font('display', 700, 19)).toEqual({ fontFamily: 'Bricolage-700-18' });
  expect(font('body', 650)).toEqual({ fontFamily: 'Hanken-600' });
});

test('only real (non-fictional) friends can be planned with', () => {
  expect(canPlan({ fictional: false })).toBe(true);
  expect(canPlan({})).toBe(true);
  expect(canPlan({ fictional: true })).toBe(false);
  expect(canPlan(undefined)).toBe(false);
});
