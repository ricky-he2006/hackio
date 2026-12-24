/** Screen 8 · Place page. */
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Image, Linking, Pressable, View } from 'react-native';
import { openCrew, toggleSave } from '@/actions';
import { Quote, useColor, useNameOf } from '@/components/blocks';
import { Content, IconCircle, Screen } from '@/components/chrome';
import { BackIcon, CaretIcon, CheckIcon } from '@/components/icons';
import { Av, Btn, Card, Col, LabelPill, Pill, Row, Score, T } from '@/components/ui';
import { absolute } from '@/api/client';
import type { PlaceDetail } from '@/api/types';
import { cap, group, initials, meta, price, typeTag } from '@/lib/format';
import { chooseAction } from '@/lib/safety';
import { back, go } from '@/nav';
import { store, useStore, useAction } from '@/store';
import { colors, font, type } from '@/theme';

export default function PlaceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { S, version } = useStore();
  const act = useAction();
  const nameOf = useNameOf(), color = useColor();
  const [p, setP] = useState<PlaceDetail | null>(null);
  const load = useCallback(() => store.api<PlaceDetail>('/place?id=' + encodeURIComponent(id)).then(setP).catch(e => store.showToast(e.message)), [id]);
  // Reload whenever app state changes (save, review), like refresh() re-fetching the current place on the web.
  const rev = S ? S.myReviews.length + S.me.saved.length : 0;
  useEffect(() => { void load(); }, [load, rev]);
  const m = p ? (store.requestMedia(p.id), store.media.get(p.id)) : null;
  void version;
  return (
    <Screen bg={colors.lav2}>
      <View style={{ position: 'relative', height: 196, flexShrink: 0, backgroundColor: colors.lav2, borderBottomWidth: 2, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
        {m?.photo ? <Image source={{ uri: absolute(m.photo) }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} /> : p ? <T style={{ ...font('display', 800, 56), fontSize: 56, opacity: 0.22 }}>{initials(p.name)}</T> : null}
        {m?.photo && m.attribution ? <View style={{ position: 'absolute', left: 4, bottom: 3, backgroundColor: 'rgba(255,253,247,.85)', paddingHorizontal: 4, borderRadius: 4 }}><T style={{ ...font('body', 600), fontSize: 9, color: colors.muted2 }}>Photo: {m.attribution} · Google</T></View> : null}
        {m && !m.photo ? <View style={{ position: 'absolute', bottom: 12, alignSelf: 'center', paddingHorizontal: 10, paddingVertical: 2, borderRadius: 999, backgroundColor: 'rgba(255,253,247,.9)', borderWidth: 2, borderColor: colors.ink }}><T style={{ ...font('body', 700), fontSize: 12 }}>Photo not found</T></View> : null}
        <IconCircle label="Back" onPress={back} style={{ position: 'absolute', top: 16, left: 16 }}><BackIcon /></IconCircle>
      </View>
      <View style={{ flex: 1, backgroundColor: colors.white }}>
        {!p ? <Content><T style={type.meta}>Loading…</T></Content> : (
          <Content gap={16}>
            <Row top gap={12}>
              <View style={{ flex: 1 }}>
                <T accessibilityRole="header" style={[type.title, type.t30]}>{p.name}</T>
                <T style={[type.meta, { marginTop: 4 }]}>{meta([typeTag(p)[0], p.area, price(p)])}</T>
                <Where p={p} google={m?.address} />
              </View>
              <Col gap={4} style={{ alignItems: 'center' }}>
                <Score value={p.friendScore} size="s62" label="Friend score" />
                <T style={[type.eyebrow, { fontSize: 11, lineHeight: 14, letterSpacing: 0.33 }]}>{p.friendCount} friend{p.friendCount === 1 ? '' : 's'}</T>
              </Col>
            </Row>
            <Row gap={8}>
              {p.myRating != null
                ? <Btn flex variant="lav" smText onPress={() => go(`/log/${encodeURIComponent(p.id)}`)} accessibilityState={{ selected: true }}><CheckIcon />{`Been · ${p.myRating.toFixed(1)}`}</Btn>
                : <Btn flex smText onPress={() => go(`/log/${encodeURIComponent(p.id)}`)}>Been</Btn>}
              <Btn flex smText variant={p.saved ? 'lav' : 'default'} onPress={act(async () => { await toggleSave(p.id); await load(); })} accessibilityState={{ selected: p.saved }}>{p.saved ? <><CheckIcon />Saved</> : 'Want to try'}</Btn>
              {group(p) === 'Eat & Drink' ? <Btn flex variant="primary" smText onPress={() => openCrew({ placeId: p.id, placeName: p.name })}>Plan this</Btn> : null}
            </Row>
            {p.tagCounts.length ? (
              <View>
                <T style={type.eyebrow}>What friends say</T>
                <Row wrap gap={8} style={{ marginTop: 8 }}>{p.tagCounts.map(t => <LabelPill key={t.tag}>{`${cap(t.tag)} · ${t.count}`}</LabelPill>)}</Row>
              </View>
            ) : null}
            <Col gap={10}>
              <T style={type.eyebrow}>Friends’ reviews</T>
              {p.reviews.length ? p.reviews.map(rv => (
                <Card key={rv.id} row gap={10} style={{ alignItems: 'flex-start', paddingVertical: 10, paddingHorizontal: 12 }}>
                  <Av user={rv.author} size={34} bg={color(rv.author)} />
                  <View style={{ flex: 1 }}>
                    <Row between><T style={type.body14}><T style={font('body', 700)}>{nameOf(rv.author)}</T>{rv.synthetic ? <T style={type.meta12}> · demo</T> : null}</T><T style={[type.body14, font('display', 800, 14)]}>{rv.rating.toFixed(1)}</T></Row>
                    <Quote size={22}>“{rv.quote}”</Quote>
                  </View>
                </Card>
              )) : <T style={type.meta}>No one in your circle has rated this yet.</T>}
            </Col>
            <Pill accessibilityLabel={`More about ${p.name}`} style={{ alignSelf: 'flex-start' }} onPress={() => chooseAction(p.name, [
              { label: 'Check current details', run: () => go(`/facts?placeId=${encodeURIComponent(p.id)}`) },
              ...(p.mapsLink ? [{ label: 'Open in Google Maps', run: () => void Linking.openURL(p.mapsLink!) }] : []),
              ...(p.source && /^https?:/i.test(p.source) ? [{ label: 'See the source', run: () => void Linking.openURL(p.source!) }] : []),
            ])}>More<CaretIcon /></Pill>
          </Content>
        )}
      </View>
    </Screen>
  );
}

/** The street address under the name. When there's more to say (the full address, listed hours) it opens to show it.
 *  An address that came from Google says so, as Google asks. */
function Where({ p, google }: { p: PlaceDetail; google?: string | null }) {
  const [open, setOpen] = useState(false);
  const full = p.address || google;
  if (!full && !p.hours) return null;
  const street = full ? full.split(',')[0] : 'Listed hours', more = !!p.hours || street !== full || street.length > 30;
  const fromGoogle = !p.address && !!google;
  const line = (
    <Row gap={4}>
      <T numberOfLines={open ? undefined : 1} style={[type.meta, { flexShrink: 1 }]}>{open && full ? full : street}</T>
      {fromGoogle && !open ? <T style={type.meta12}>· Google Maps</T> : null}
      {more ? <View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}><CaretIcon /></View> : null}
    </Row>
  );
  return (
    <View style={{ marginTop: 2 }}>
      {more ? <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={full ? `Address: ${open ? full : street}` : 'Listed hours'} hitSlop={8} onPress={() => setOpen(!open)}>{line}</Pressable> : line}
      {fromGoogle && open ? <T style={type.meta12}>Address from Google Maps</T> : null}
      {open && p.hours ? <T style={[type.meta, { marginTop: 2 }]}>{full ? 'Hours: ' : ''}{p.hours.split(/;\s*/).join('\n')}</T> : null}
    </View>
  );
}
