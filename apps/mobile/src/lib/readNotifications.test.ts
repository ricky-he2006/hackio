import AsyncStorage from '@react-native-async-storage/async-storage';
import { beforeEach, expect, jest, test } from '@jest/globals';
import { KEEP, loadRead, saveRead } from './readNotifications';

jest.mock('@react-native-async-storage/async-storage', () => {
  const m = new Map<string, string>();
  return { __esModule: true, default: { getItem: async (k: string) => m.get(k) ?? null, setItem: async (k: string, v: string) => { m.set(k, v); }, clear: async () => m.clear() } };
});
beforeEach(() => AsyncStorage.clear());

test('read notifications survive a restart, separately for each account', async () => {
  await saveRead('aditya', new Set(['a', 'b']));
  expect([...(await loadRead('aditya'))]).toEqual(['a', 'b']);
  expect((await loadRead('ricky')).size).toBe(0);
});
test('only the newest keys are kept, and broken storage reads as empty', async () => {
  await saveRead('aditya', new Set(Array.from({ length: KEEP + 5 }, (_, i) => `k${i}`)));
  const read = await loadRead('aditya');
  expect(read.size).toBe(KEEP);
  expect(read.has('k4')).toBe(false);
  expect(read.has(`k${KEEP + 4}`)).toBe(true);
  await AsyncStorage.setItem('disco.readNotifications.aditya', '{oops');
  expect((await loadRead('aditya')).size).toBe(0);
});
