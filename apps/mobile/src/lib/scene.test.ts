import { expect, test } from '@jest/globals';
import { cluster, matches, zoomTo, type ScenePlace } from './scene';

const at = (id: string, lat: number, lon: number, more: Partial<ScenePlace> = {}): ScenePlace => ({ id, name: id, category: 'cafe', lat, lon, kind: 'coffee', open: null, saved: false, myRating: null, friendCount: 0, friendScore: null, top: null, ...more });
const region = { latitude: 40, longitude: -83, latitudeDelta: 0.1, longitudeDelta: 0.1 }, size = { width: 400, height: 400 };

test('overlapping pins group under the one friends know best; distant and off-screen pins do not', () => {
  const groups = cluster([at('a', 40, -83), at('b', 40.001, -83, { friendCount: 2 }), at('c', 40.03, -83.03), at('far', 41, -83)], region, size);
  expect(groups.map(g => [g.key, g.places.length])).toEqual([['b', 2], ['c', 1]]);
  expect(groups[0].lat).toBe(40.001);
});
test('the selected pin always stands alone, and close up nothing groups', () => {
  const pins = [at('a', 40, -83), at('b', 40.001, -83), at('c', 40.0005, -83)];
  expect(cluster(pins, region, size, { alone: 'a' }).find(g => g.key === 'a')!.places).toHaveLength(1);
  expect(cluster([at('a', 40, -83), at('b', 40, -83)], { ...region, latitudeDelta: 0.002, longitudeDelta: 0.002 }, size)).toHaveLength(2);
});
test('tapping a group always zooms in, even when its pins share one spot', () => {
  expect(zoomTo([at('a', 40, -83), at('b', 40, -83)], region).latitudeDelta).toBeLessThan(0.003);
  expect(zoomTo([at('a', 39.96, -83), at('b', 40.04, -83)], region).latitudeDelta).toBeCloseTo(0.06);
});
test('filters: friends, my live saves, open now (unknown hours do not count) and kind', () => {
  const p = at('a', 40, -83, { friendCount: 1 }), all = { who: 'all', open: false, kind: null } as const, none = new Set<string>();
  expect(matches(p, { ...all, who: 'friends' }, none)).toBe(true);
  expect(matches(p, { ...all, who: 'saved' }, none)).toBe(false);
  expect(matches(p, { ...all, who: 'saved' }, new Set(['a']))).toBe(true);
  expect(matches(p, { ...all, open: true }, none)).toBe(false);
  expect(matches(p, { ...all, kind: 'bar' }, none)).toBe(false);
});
