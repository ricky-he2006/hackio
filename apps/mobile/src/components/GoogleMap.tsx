/** The Google map itself, with the Scene's pins. Only loaded when the build has a
 *  Maps key (lib/maps.ts); GoogleMap.web.tsx stands in on the web. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import { CITY, type Region } from '@/lib/city';
import { mapStyle } from '@/lib/mapStyle';
import { cluster, zoomTo, type Cluster, type ScenePlace } from '@/lib/scene';
import { GroupPin, DotPin, PlacePin } from './pins';

export interface SceneMapProps {
  places: ScenePlace[];
  saved: ReadonlySet<string>;
  selected?: string;
  start: Region;
  /** Fly here. A new object each time, so asking twice for the same place works. */
  target: { region: Region } | null;
  me: boolean;
  padding: { top: number; bottom: number };
  onSelect: (p: ScenePlace | null) => void;
  onRegion: (r: Region) => void;
}

/** Google draws a marker from a snapshot of its view. Keep re-snapshotting only briefly after something changes:
 *  leaving it on for every pin makes panning stutter. The library can't name pins for VoiceOver, which is why the
 *  screen also has a list. */
function Pin({ c, saved, selected, onPress }: { c: Cluster; saved: boolean; selected: boolean; onPress: () => void }) {
  const p = c.places[0], n = c.places.length, look = `${n}|${selected}|${saved}|${p.friendScore}|${p.top?.author.id}`;
  const [settled, setSettled] = useState('');
  useEffect(() => { const t = setTimeout(() => setSettled(look), 700); return () => clearTimeout(t); }, [look]);
  const known = p.friendCount > 0 || saved || p.myRating != null;
  return (
    <Marker coordinate={{ latitude: c.lat, longitude: c.lon }} anchor={{ x: 0.5, y: n > 1 || (!known && !selected) ? 0.5 : 1 }} zIndex={selected ? 1000 : n > 1 ? 500 : known ? 100 : 1}
      tracksViewChanges={settled !== look} onPress={e => { e.stopPropagation(); onPress(); }}>
      {n > 1 ? <GroupPin count={n} quiet={!known} /> : known || selected ? <PlacePin p={p} saved={saved} selected={selected} /> : <DotPin kind={p.kind} />}
    </Marker>
  );
}

export function SceneMap({ places, saved, selected, start, target, me, padding, onSelect, onRegion }: SceneMapProps) {
  const map = useRef<MapView>(null);
  const [ready, setReady] = useState(false), [region, setRegion] = useState(start), [size, setSize] = useState({ width: 390, height: 600 });
  useEffect(() => { if (ready && target) map.current?.animateToRegion(target.region, 600); }, [ready, target]);
  // Centre a tapped pin at the same zoom, once the card has changed the padding; near an edge it would end up covered.
  const open = (p: ScenePlace) => { onSelect(p); setTimeout(() => map.current?.animateCamera({ center: { latitude: p.lat, longitude: p.lon } }, { duration: 350 }), 60); };
  const groups = useMemo(() => cluster(places, region, size, { alone: selected }), [places, region, size, selected]);
  return (
    <View style={StyleSheet.absoluteFill} onLayout={e => setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}>
      <MapView ref={map} provider={PROVIDER_GOOGLE} style={StyleSheet.absoluteFill} customMapStyle={mapStyle} initialRegion={start}
        mapPadding={{ top: padding.top, bottom: padding.bottom, left: 8, right: 8 }} minZoomLevel={10} maxZoomLevel={19}
        rotateEnabled={false} pitchEnabled={false} toolbarEnabled={false} showsCompass={false} showsMyLocationButton={false} showsUserLocation={me} showsIndoors={false}
        onMapReady={() => { const b = CITY.bounds; map.current?.setMapBoundaries({ latitude: b.north, longitude: b.east }, { latitude: b.south, longitude: b.west }); setReady(true); }}
        onRegionChangeComplete={r => { setRegion(r); onRegion(r); }} onPress={() => onSelect(null)}>
        {groups.map(c => (
          <Pin key={`${c.key}:${c.places.length > 1 ? 'group' : 'one'}`} c={c} saved={saved.has(c.places[0].id)} selected={c.places.length === 1 && c.key === selected}
            onPress={() => { if (c.places.length > 1) map.current?.animateToRegion(zoomTo(c.places, region), 450); else open(c.places[0]); }} />
        ))}
      </MapView>
    </View>
  );
}
