/** Google Maps in Disco's colors: cream land, lavender parks, soft blue water, sunny highways, ink labels. Google's own
 *  business pins and transit are off, so the only pins are ours. */
import type { MapStyleElement } from 'react-native-maps';
import { colors } from '@/theme';

const CREAM = '#FFFAEC', BUILT = '#FFF3DA', PARK = '#DCCFFF', WATER = '#A9D3FF', ROAD = '#FFFDF7', EDGE = '#E8D9B5', HIGHWAY = '#FFD666', HIGHWAY_EDGE = '#C99A1E';
const rule = (featureType: string | undefined, elementType: string | undefined, ...stylers: object[]): MapStyleElement => ({ ...(featureType ? { featureType } : {}), ...(elementType ? { elementType } : {}), stylers });
export const mapStyle: MapStyleElement[] = [
  rule(undefined, 'geometry', { color: CREAM }),
  rule(undefined, 'labels.icon', { visibility: 'off' }),
  rule(undefined, 'labels.text.fill', { color: colors.ink }),
  rule(undefined, 'labels.text.stroke', { color: ROAD }, { weight: 3 }),
  rule('landscape.man_made', 'geometry', { color: BUILT }),
  rule('landscape.natural', 'geometry', { color: CREAM }),
  rule('poi', undefined, { visibility: 'off' }),
  rule('poi.park', 'geometry', { visibility: 'on' }, { color: PARK }),
  rule('poi.park', 'labels.text', { visibility: 'on' }),
  rule('poi.park', 'labels.text.fill', { color: '#5B3FA8' }),
  rule('poi.school', 'geometry', { visibility: 'on' }, { color: '#FFE3DA' }),
  rule('transit', undefined, { visibility: 'off' }),
  rule('road', 'geometry.fill', { color: ROAD }),
  rule('road', 'geometry.stroke', { color: EDGE }),
  rule('road.highway', 'geometry.fill', { color: HIGHWAY }),
  rule('road.highway', 'geometry.stroke', { color: HIGHWAY_EDGE }),
  rule('road.local', 'labels.text.fill', { color: '#6B6676' }),
  rule('water', 'geometry', { color: WATER }),
  rule('water', 'labels.text.fill', { color: '#1F4F82' }),
  rule('administrative', 'geometry.stroke', { color: EDGE }),
  rule('administrative.land_parcel', undefined, { visibility: 'off' }),
];
