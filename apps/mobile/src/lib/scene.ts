/** The Scene's data shapes and pure logic: filters and clustering. */
import type { Place, User } from '@/api/types';
import type { Region } from './city';

export type Kind = 'coffee' | 'bar' | 'food' | 'live' | 'outdoors' | 'other';
/** One pin, as GET /api/scene returns it. */
export interface ScenePlace extends Place {
  lat: number; lon: number; kind: Kind; open: boolean | null; saved: boolean; myRating: number | null;
  friendCount: number; friendScore: number | null; top: { author: User; quote: string; rating: number } | null;
}
export interface SceneFilter { who: 'all' | 'friends' | 'saved'; open: boolean; kind: Kind | null }
export const KINDS: [Kind, string][] = [['food', 'Food'], ['coffee', 'Coffee & sweets'], ['bar', 'Bars'], ['live', 'Shows & fun'], ['outdoors', 'Outdoors']];

/** Below this span (a few blocks) the map also shows places your friends haven't been to. */
export const NEARBY_SPAN = 0.014;
/** Closer than this every pin stands alone. */
export const SPLIT_SPAN = 0.003;

export const matches = (p: ScenePlace, f: SceneFilter, saved: ReadonlySet<string>) =>
  (f.who === 'all' || (f.who === 'friends' ? p.friendCount > 0 : saved.has(p.id))) && (!f.open || p.open === true) && (!f.kind || p.kind === f.kind);

export interface Cluster { key: string; lat: number; lon: number; places: ScenePlace[] }
/** Groups pins that would overlap on screen. The best-known pin of each group leads it, and the group sits exactly on
 *  that place. `alone` (the selected pin) never joins a group. */
export function cluster(places: ScenePlace[], region: Region, size: { width: number; height: number }, { radius = 58, alone }: { radius?: number; alone?: string } = {}): Cluster[] {
  const west = region.longitude - region.longitudeDelta / 2, north = region.latitude + region.latitudeDelta / 2;
  const at = (p: ScenePlace) => ({ x: ((p.lon - west) / region.longitudeDelta) * size.width, y: ((north - p.lat) / region.latitudeDelta) * size.height });
  const margin = 60, split = region.latitudeDelta <= SPLIT_SPAN;
  const weight = (p: ScenePlace) => (p.friendCount ? 100 + p.friendCount : 0) + (p.myRating != null ? 50 : 0) + (p.saved ? 40 : 0);
  const out: (Cluster & { x: number; y: number; solo: boolean })[] = [];
  for (const p of [...places].sort((a, b) => weight(b) - weight(a) || a.id.localeCompare(b.id))) {
    const { x, y } = at(p), solo = p.id === alone;
    if (!solo && (x < -margin || y < -margin || x > size.width + margin || y > size.height + margin)) continue;
    const near = solo || split ? undefined : out.find(c => !c.solo && Math.hypot(c.x - x, c.y - y) < radius);
    if (near) near.places.push(p); else out.push({ key: p.id, lat: p.lat, lon: p.lon, places: [p], x, y, solo });
  }
  return out.map(({ key, lat, lon, places: group }) => ({ key, lat, lon, places: group }));
}
/** The region that shows a whole group, always closer than now so a tap makes progress. */
export function zoomTo(places: { lat: number; lon: number }[], now: Region): Region {
  const lats = places.map(p => p.lat), lons = places.map(p => p.lon), s = Math.min(...lats), n = Math.max(...lats), w = Math.min(...lons), e = Math.max(...lons);
  const lat = Math.min(Math.max((n - s) * 1.6, SPLIT_SPAN * 0.9), now.latitudeDelta * 0.6);
  return { latitude: (n + s) / 2, longitude: (e + w) / 2, latitudeDelta: lat, longitudeDelta: Math.min(Math.max((e - w) * 1.6, SPLIT_SPAN * 0.9), now.longitudeDelta * 0.6) };
}
export const boxQuery = (r: Region) => `south=${r.latitude - r.latitudeDelta / 2}&north=${r.latitude + r.latitudeDelta / 2}&west=${r.longitude - r.longitudeDelta / 2}&east=${r.longitude + r.longitudeDelta / 2}`;
