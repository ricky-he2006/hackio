/** The Scene: the map of what your people are into. Friends' picks and your own list are always there; get close and the
 *  rest of the neighbourhood appears. Opened with ?place=<id> it flies to that pin and slides its card up. Without
 *  Google Maps in the build (the web preview, or no key) the same places show as a list. */
import { router, useCanGoBack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Keyboard, Pressable, ScrollView, TextInput, View } from 'react-native';
import { ensureLocation, openCrew, toggleSave } from '@/actions';
import { PhotoCredit, PlacePhoto, PlaceTag, Quote, useNameOf } from '@/components/blocks';
import { Content, IconCircle, NotificationButton, Screen, TabBar, styles as chrome } from '@/components/chrome';
import { BackIcon, BookmarkIcon, CloseIcon, SearchIcon } from '@/components/icons';
import { DotPin } from '@/components/pins';
import { Btn, Card, Chip, EmptyCard, Row, Score, Sticker, T } from '@/components/ui';
import { CITY, inCity, type Region } from '@/lib/city';
import { group, meta, price } from '@/lib/format';
import { googleMap, mapsReady } from '@/lib/maps';
import { boxQuery, KINDS, matches, NEARBY_SPAN, type SceneFilter, type ScenePlace } from '@/lib/scene';
import { back, goPlace } from '@/nav';
import { store, useAction, useStore } from '@/store';
import { colors, font, shadow, type } from '@/theme';
import Svg, { Circle, Path } from 'react-native-svg';

const { SceneMap } = mapsReady ? googleMap() : { SceneMap: null };
const INK = colors.ink, TOP = 116, CARD_H = 232;
const asMap = () => !!SceneMap && !store.ui.scene.list;
const load = (query: string) => store.api<{ places: ScenePlace[]; more: boolean }>('/scene' + query);
/** The place sits above the card, close enough to read the streets around it. */
const closeUp = (p: { lat: number; lon: number }): Region => ({ latitude: p.lat, longitude: p.lon, latitudeDelta: 0.009, longitudeDelta: 0.009 });
const openText = (p: ScenePlace) => (p.open === true ? 'Open now' : p.open === false ? 'Closed now' : '');

export default function SceneScreen() {
  const { place } = useLocalSearchParams<{ place?: string }>();
  const { S } = useStore();
  const act = useAction();
  const canGoBack = useCanGoBack();
  const ui = store.ui.scene, filter = ui.filter;
  const [picks, setPicks] = useState<ScenePlace[] | null>(null), [near, setNear] = useState<ScenePlace[]>([]), [more, setMore] = useState(false);
  const [selected, setSelected] = useState<ScenePlace | null>(null), [target, setTarget] = useState<{ region: Region } | null>(null);
  const [q, setQ] = useState(''), [found, setFound] = useState<ScenePlace[] | null>(null);
  const [region, setRegion] = useState(ui.region);
  const saved = useMemo(() => new Set(S?.me.saved || []), [S?.me.saved]);
  const revision = S?.revision;

  useEffect(() => { let on = true; load('').then(r => { if (on) setPicks(r.places); }).catch(e => store.showToast(e.message)); return () => { on = false; }; }, [revision]);

  const pick = useCallback((p: ScenePlace, fly = true) => { if (store.ui.scene.list) { store.ui.scene.list = false; store.bump(); } setSelected(p); if (fly) setTarget({ region: closeUp(p) }); }, []);
  useEffect(() => {
    if (!place) return;
    let on = true;
    load(`?id=${encodeURIComponent(place)}`).then(r => { if (!on) return; if (r.places[0]) pick(r.places[0]); else router.replace(`/place/${encodeURIComponent(place)}`); }).catch(e => store.showToast(e.message));
    return () => { on = false; };
  }, [place, pick]);

  // The browsing layer: only close up, only when looking at everything, and only after the map settles.
  const close = mapsReady && filter.who === 'all' && region.latitudeDelta < NEARBY_SPAN;
  useEffect(() => {
    if (!close) return;
    let on = true;
    const t = setTimeout(() => {
      load(`?${boxQuery(region)}${filter.kind ? `&kind=${filter.kind}` : ''}${filter.open ? '&open=1' : ''}`).then(r => { if (on) { setNear(r.places); setMore(r.more); } }).catch(() => {});
    }, 250);
    return () => { on = false; clearTimeout(t); };
  }, [close, region, filter.kind, filter.open]);

  const text = q.trim();
  useEffect(() => {
    if (text.length < 2) return;
    let on = true;
    const t = setTimeout(() => { load(`?q=${encodeURIComponent(text)}`).then(r => { if (on) setFound(r.places); }).catch(e => store.showToast(e.message)); }, 250);
    return () => { on = false; clearTimeout(t); };
  }, [text]);
  const results = text.length >= 2 ? found : null;

  const shown = useMemo(() => {
    const seen = new Set<string>();
    return [...(selected ? [selected] : []), ...[...(picks || []), ...(close ? near : [])].filter(p => matches(p, filter, saved))].filter(p => !seen.has(p.id) && !!seen.add(p.id));
  }, [picks, near, close, filter, saved, selected]);

  if (!S) return null;
  const setFilter = (patch: Partial<SceneFilter>) => { ui.filter = { ...filter, ...patch }; setSelected(null); store.bump(); };
  const choose = (p: ScenePlace) => { Keyboard.dismiss(); setQ(''); setFound(null); if (mapsReady) pick(p); else goPlace(p.id); };
  const locate = act(async () => {
    store.showToast('Finding you…');
    await ensureLocation({ fresh: true });
    const at = store.ui.location;
    if (!at) {
      store.showToast(store.ui.locationStatus === 'denied' ? 'Turn on location for Disco in the Settings app to see what’s around you.' : 'Couldn’t find you just now. Try again in a moment.');
      return;
    }
    if (inCity(at)) { store.hideToast(); setTarget({ region: closeUp(at) }); return; }
    // Out of town: there's nothing to show there yet, so come back to the city instead of doing nothing.
    setTarget({ region: { ...CITY.home } });
    store.showToast(`You’re outside ${CITY.name}, so here’s the city instead.`);
  });

  const list = shown.filter(p => p !== selected || matches(p, filter, saved)).sort((a, b) => (b.friendScore ?? b.myRating ?? -1) - (a.friendScore ?? a.myRating ?? -1));
  const empty = picks && !shown.length;
  const row = (p: ScenePlace, onPress: () => void) => (
    <Pressable key={p.id} accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6, paddingHorizontal: 10, opacity: pressed ? 0.7 : 1 })}>
      <DotPin kind={p.kind} />
      <View style={{ flex: 1 }}><T numberOfLines={1} style={{ ...font('body', 700), fontSize: 15, lineHeight: 20 }}>{p.name}</T><T numberOfLines={1} style={type.meta12}>{meta([p.address?.split(',')[0] || p.area, p.friendCount ? `${p.friendCount} friend${p.friendCount === 1 ? '' : 's'}` : '', openText(p)])}</T></View>
      {p.friendScore != null ? <Score value={p.friendScore} size="s44" label="Friend score" /> : null}
    </Pressable>
  );
  const toggleList = () => { ui.list = !ui.list; setSelected(null); setTarget(null); store.bump(); };
  const controls = (
    <View pointerEvents="box-none" style={asMap() ? { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 3 } : { zIndex: 3 }}>
      <View style={{ marginTop: 12, marginHorizontal: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        {SceneMap && ui.list ? <Pressable accessibilityRole="button" accessibilityLabel="Back to the map" onPress={toggleList} style={chrome.back}><BackIcon /></Pressable> : null}
        <View style={{ flex: 1, height: 48, flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 14, paddingRight: 4, borderWidth: 2, borderColor: INK, borderRadius: 999, backgroundColor: colors.paper, ...shadow(3) }}>
          <SearchIcon color={colors.muted} />
          <TextInput accessibilityLabel={`Search places in ${CITY.name}`} value={q} onChangeText={t => { setQ(t); setFound(null); }} placeholder={`Search ${CITY.name}`} placeholderTextColor={colors.muted} autoCorrect={false} autoComplete="off" returnKeyType="search"
            style={{ flex: 1, height: 44, fontSize: 15, color: INK, ...font('body', 400) }} />
          {q ? <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => { setQ(''); setFound(null); }} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}><CloseIcon /></Pressable> : null}
        </View>
        </View>
        {results ? (
          <ScrollView keyboardShouldPersistTaps="handled" style={{ marginTop: 8, maxHeight: 290, borderWidth: 2, borderColor: INK, borderRadius: 14, backgroundColor: colors.paper, ...shadow(4) }} contentContainerStyle={{ paddingVertical: 4 }}>
            {results.length ? results.map(p => row(p, () => choose(p))) : <T style={[type.meta, { padding: 14 }]}>Nothing in {CITY.name} matches that.</T>}
          </ScrollView>
        ) : null}
      </View>
      {results ? null : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel="Filter the map" style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingTop: 10, paddingBottom: 6, paddingHorizontal: 16 }}>
          <Chip pressed={filter.who === 'friends'} onPress={() => setFilter({ who: filter.who === 'friends' ? 'all' : 'friends' })}>Friends’ picks</Chip>
          <Chip pressed={filter.who === 'saved'} onPress={() => setFilter({ who: filter.who === 'saved' ? 'all' : 'saved' })}>Want to try</Chip>
          <Chip pressed={filter.open} onPress={() => setFilter({ open: !filter.open })}>Open now</Chip>
          {KINDS.map(([k, label]) => <Chip key={k} pressed={filter.kind === k} onPress={() => setFilter({ kind: filter.kind === k ? null : k })}>{label}</Chip>)}
        </ScrollView>
      )}
    </View>
  );

  return (
    <Screen>
      <View style={{ height: 64, flexShrink: 0, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: 2, borderColor: INK, backgroundColor: colors.white }}>
        {place && canGoBack && !(SceneMap && ui.list) ? <IconCircle label="Back" onPress={back}><BackIcon /></IconCircle> : null}
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <T accessibilityRole="header" style={{ ...font('display', 800, 26), fontSize: 26, lineHeight: 30 }}>Scene</T>
          <Sticker text={CITY.name} tone="yellow" isStatic tilt={-3} style={{ alignSelf: 'center' }} />
        </View>
        <NotificationButton />
      </View>
      {SceneMap && !ui.list ? (
        <View style={{ flex: 1, overflow: 'hidden', backgroundColor: colors.cream }}>
          <SceneMap places={shown} saved={saved} selected={selected?.id} start={ui.region} target={target} me={store.ui.locationStatus === 'live'} padding={{ top: TOP, bottom: selected ? CARD_H : 0 }}
            onSelect={p => { if (p) pick(p, false); else setSelected(null); }} onRegion={r => { ui.region = r; setRegion(r); }} />
          {controls}
          {selected ? null : (
            <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 30, alignItems: 'center', paddingHorizontal: 76 }}>
              {empty || (close && more) ? <View pointerEvents="none" style={{ borderWidth: 2, borderColor: INK, borderRadius: 999, backgroundColor: colors.paper, paddingVertical: 6, paddingHorizontal: 14 }}><T style={{ ...font('body', 700), fontSize: 13, textAlign: 'center' }}>{empty ? 'Nothing here matches those filters' : 'Zoom in for more places'}</T></View> : null}
              <IconCircle label="Show these places as a list" onPress={toggleList} size={48} style={{ position: 'absolute', right: 16, bottom: 58, ...shadow(3) }}>
                <Svg width={22} height={22} viewBox="0 0 22 22"><Path d="M8 5h11M8 11h11M8 17h11M3 5h.5M3 11h.5M3 17h.5" stroke={INK} strokeWidth={2.4} strokeLinecap="round" /></Svg>
              </IconCircle>
              <IconCircle label="Show where I am" onPress={locate} size={48} style={{ position: 'absolute', right: 16, bottom: 0, ...shadow(3) }}>
                <Svg width={22} height={22} viewBox="0 0 22 22"><Circle cx={11} cy={11} r={6} fill="none" stroke={INK} strokeWidth={2.2} /><Circle cx={11} cy={11} r={2} fill={INK} /><Path d="M11 1.5v3M11 17.5v3M1.5 11h3M17.5 11h3" stroke={INK} strokeWidth={2.2} strokeLinecap="round" /></Svg>
              </IconCircle>
            </View>
          )}
          {selected ? <PlaceCard key={selected.id} p={selected} saved={saved.has(selected.id)} onClose={() => setSelected(null)} onSave={act(() => toggleSave(selected.id))} /> : null}
        </View>
      ) : (
        <>
          {controls}
          <Content gap={8} contentStyle={{ paddingTop: 8 }}>
            {list.length ? list.map(p => <Card key={p.id}>{row(p, () => choose(p))}</Card>) : picks ? <EmptyCard title="Nothing here matches" body="Try fewer filters, or search for a place by name." /> : <T style={type.meta}>Loading…</T>}
          </Content>
        </>
      )}
      <TabBar active="scene" />
    </Screen>
  );
}

function PlaceCard({ p, saved, onClose, onSave }: { p: ScenePlace; saved: boolean; onClose: () => void; onSave: () => void }) {
  const nameOf = useNameOf();
  const [y] = useState(() => new Animated.Value(280));
  const started = useRef(false);
  useEffect(() => { if (started.current) return; started.current = true; Animated.spring(y, { toValue: 0, useNativeDriver: true, damping: 18, stiffness: 190 }).start(); }, [y]);
  return (
    <Animated.View style={{ position: 'absolute', left: 14, right: 16, bottom: 28, zIndex: 4, transform: [{ translateY: y }] }}>
      <Card pad="pad" radius={16} sh={5} gap={10}>
        <Row top gap={12}>
          <PlacePhoto p={p} size="t72" withPhoto action={false} />
          <View style={{ flex: 1, minWidth: 0, gap: 2, paddingRight: 30 }}>
            <T accessibilityRole="header" numberOfLines={2} style={type.h19}>{p.name}</T>
            <Row gap={6}><PlaceTag p={p} /><T numberOfLines={1} style={[type.meta12, { flexShrink: 1 }]}>{meta([openText(p), price(p), p.area])}</T></Row>
            <PhotoCredit p={p} />
          </View>
        </Row>
        {p.top ? (
          <Row gap={10}><Score value={p.friendScore} size="s44" label="Friend score" /><Quote size={22} style={{ flex: 1 }}>“{p.top.quote.length > 90 ? p.top.quote.slice(0, 88) + '…' : p.top.quote}” <T style={{ ...font('body', 600), fontSize: 13, color: colors.muted }}>{nameOf(p.top.author)}{p.friendCount > 1 ? ` +${p.friendCount - 1}` : ''}</T></Quote></Row>
        ) : <T style={type.meta}>{p.myRating != null ? `You rated it ${p.myRating.toFixed(1)}. None of your friends have yet.` : 'None of your friends have rated this yet. Be the first?'}</T>}
        <Row gap={8}>
          <Btn flex size="h44" smText variant={saved ? 'lav' : 'default'} accessibilityState={{ selected: saved }} onPress={onSave}><BookmarkIcon on={saved} />{saved ? 'Saved' : 'Want to try'}</Btn>
          {group(p) === 'Eat & Drink' ? <Btn flex size="h44" smText variant="primary" onPress={() => openCrew({ placeId: p.id, placeName: p.name })}>Plan it</Btn> : null}
          <Btn flex size="h44" smText onPress={() => goPlace(p.id)}>Full details</Btn>
        </Row>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} hitSlop={6} style={{ position: 'absolute', top: 4, right: 4, width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}><CloseIcon /></Pressable>
      </Card>
    </Animated.View>
  );
}
