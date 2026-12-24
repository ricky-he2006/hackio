import { expect, jest, test } from '@jest/globals';
import { habitsUnlocked } from './rewards';

jest.mock('@/store', () => ({ store: {} }));

const none = { balance: 0, habits: [], offers: [] };

test('a new person does not see habits and coins', () => {
  expect(habitsUnlocked([], none)).toBe(false);
  expect(habitsUnlocked([], null)).toBe(false);
  expect(habitsUnlocked([{ state: 'negotiating' }, { state: 'invited' }, { state: 'cancelled' }], none)).toBe(false);
});
test('a confirmed plan brings them in', () => {
  expect(habitsUnlocked([{ state: 'confirmed' }], none)).toBe(true);
  expect(habitsUnlocked([{ state: 'booked' }], null)).toBe(true);
});
test('anyone already using them keeps them', () => {
  expect(habitsUnlocked([], { ...none, balance: 5 })).toBe(true);
  expect(habitsUnlocked([], { ...none, habits: [{} as any] })).toBe(true);
  expect(habitsUnlocked([], { ...none, offers: [{} as any] })).toBe(true);
});
