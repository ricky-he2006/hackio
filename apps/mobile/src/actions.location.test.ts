import { beforeEach, expect, jest, test } from '@jest/globals';
import * as Location from 'expo-location';
import { ensureLocation } from './actions';
import { store } from './store';

jest.mock('expo-location', () => ({ Accuracy: { Balanced: 3 }, requestForegroundPermissionsAsync: jest.fn(), getCurrentPositionAsync: jest.fn(), getLastKnownPositionAsync: jest.fn() }));
jest.mock('@/store', () => ({ store: { ui: {} } }));
jest.mock('@/nav', () => ({}));
jest.mock('@/lib/push', () => ({}));

const ask = Location.requestForegroundPermissionsAsync as any, find = Location.getCurrentPositionAsync as any, last = Location.getLastKnownPositionAsync as any;
const at = (latitude: number, longitude: number) => ({ coords: { latitude, longitude } });

beforeEach(() => { jest.resetAllMocks(); store.ui.location = null; store.ui.locationStatus = 'fallback'; });

test('turning location on in Settings works without a restart', async () => {
  ask.mockResolvedValueOnce({ status: 'denied' }); await ensureLocation({ fresh: true });
  expect(store.ui.locationStatus).toBe('denied');
  ask.mockResolvedValueOnce({ status: 'granted' }); find.mockResolvedValueOnce(at(40, -83)); await ensureLocation({ fresh: true });
  expect(store.ui).toMatchObject({ locationStatus: 'live', location: { lat: 40, lon: -83 } });
});
test('allowed but not found is not "denied", and the last known spot is used when there is one', async () => {
  ask.mockResolvedValue({ status: 'granted' }); find.mockRejectedValue(new Error('no fix'));
  last.mockResolvedValueOnce(null); await ensureLocation({ fresh: true });
  expect(store.ui).toMatchObject({ locationStatus: 'fallback', location: null });
  last.mockResolvedValueOnce(at(40, -83)); await ensureLocation({ fresh: true });
  expect(store.ui.locationStatus).toBe('live');
});
test('fresh follows you; otherwise the known spot is reused', async () => {
  ask.mockResolvedValue({ status: 'granted' }); find.mockResolvedValueOnce(at(40, -83)).mockResolvedValueOnce(at(42, -88));
  await ensureLocation(); await ensureLocation();
  expect(find).toHaveBeenCalledTimes(1);
  await ensureLocation({ fresh: true });
  expect(store.ui.location).toEqual({ lat: 42, lon: -88 });
});
