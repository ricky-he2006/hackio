/** The city Disco covers. Everything the map knows about "where" is here, so another city means changing this file and
 *  loading that city's places (the server's opening hours use Columbus time too: openNow in server/src/engine). */
export interface Region { latitude: number; longitude: number; latitudeDelta: number; longitudeDelta: number }
export const CITY = {
  name: 'Columbus',
  /** Where the map opens: around Ohio State. */
  home: { latitude: 39.9985, longitude: -83.0085, latitudeDelta: 0.09, longitudeDelta: 0.07 } satisfies Region,
  /** The map won't scroll past these edges. */
  bounds: { south: 39.72, west: -83.38, north: 40.28, east: -82.67 },
};
export const inCity = (p: { lat: number; lon: number }) => p.lat >= CITY.bounds.south && p.lat <= CITY.bounds.north && p.lon >= CITY.bounds.west && p.lon <= CITY.bounds.east;
