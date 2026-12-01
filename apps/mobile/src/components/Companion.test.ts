import { expect, test } from '@jest/globals';
import { artFor, speciesName } from './Companion';

const catalog = [
  { id: 'acc-cap', kind: 'accessory' as const, name: 'Cap', tier: 'shop' as const, rarity: 'common' as const, price: 100, howEarned: 'From the shop', art: { accessory: 'cap' }, sort: 1 },
  { id: 'bg-disco', kind: 'background' as const, name: 'Disco night', tier: 'starter' as const, rarity: null, price: null, howEarned: 'Starter item', art: { background: 'disco' }, sort: 1 },
];

test('item ids resolve to the art they draw; unknown or empty slots draw nothing', () => {
  const c = { name: 'Pip', species: 'bear', color: '#B79CFF', accent: '#FF6F59', accessory: 'acc-cap', background: 'bg-disco' };
  expect(artFor(c, catalog)).toEqual({ accessory: 'cap', background: 'disco' });
  expect(artFor({ ...c, accessory: null, background: 'bg-missing' }, catalog)).toEqual({ accessory: null, background: null });
  expect(artFor(c, undefined)).toEqual({ accessory: null, background: null });
});

test('species names read naturally in "with Pip the bear"', () => {
  expect(speciesName('bear')).toBe('bear');
  expect(speciesName('pup')).toBe('pup');
});
