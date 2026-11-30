/** Screen 10 · Your profile (Been / Want to try by category). The v1 You mock replaces this in Phase 3/6. */
import { Linking, Pressable, View } from 'react-native';
import { PlaceTag } from '@/components/blocks';
import { Content, IconCircle, Screen, TabBar, styles as chrome } from '@/components/chrome';
import { BookmarkIcon, CaretIcon, GearIcon } from '@/components/icons';
import { AvatarFace, Card, EmptyCard, Pill, Row, Score, Seg, T } from '@/components/ui';
import { cap, colorOf, group, meta, price, reviewDate } from '@/lib/format';
import { pickAvatar } from '@/lib/images';
import { go, goPlace } from '@/nav';
import { useStore, useAction, store } from '@/store';
import { colors, font, shadow, type } from '@/theme';
import type { Place, Review } from '@/api/types';

const CATS = ['Eat & Drink', 'Places', 'Live Events', 'Music', 'Movies & TV', 'Books', 'Products'];

export default function ProfileScreen() {
  const { S } = useStore();
  const act = useAction();
  if (!S) return null;
  type Item = { p: Place; rating?: number; review?: Review };
  const been: Item[] = S.myReviews.map(review => ({ p: review.place, rating: review.rating, review })).filter(x => x.p);
  const want: Item[] = S.savedPlaces.map(p => ({ p }));
  const extra = [...new Set([...been, ...want].map(x => group(x.p)))].filter(g => !CATS.includes(g));
  const cats = [...CATS, ...extra];
  const items = (store.ui.ptab === 'been' ? been : want).filter(x => group(x.p) === store.ui.pcat).sort((a, b) => {
    if (store.ui.ptab === 'been' && store.ui.psort === 'rating') return (b.rating ?? 0) - (a.rating ?? 0) || String(b.review?.date || '').localeCompare(String(a.review?.date || ''));
    return String(b.review?.date || '').localeCompare(String(a.review?.date || '')) || (b.rating ?? 0) - (a.rating ?? 0);
  });
  const interests = String(S.me.private.interests || '').split(',').map(s => s.trim()).filter(Boolean).join(', ');
  const stat = (n: number, label: string, onPress?: () => void) => {
    const body = <><T style={{ ...font('display', 800, 20), fontSize: 20, lineHeight: 24 }}>{n}</T><T style={[{ ...font('body', 700), fontSize: 11, lineHeight: 14 }, onPress && { textDecorationLine: 'underline' }]}>{label}</T></>;
    const s = { flex: 1, backgroundColor: colors.paper, borderWidth: 2, borderColor: colors.ink, borderRadius: 12, paddingVertical: 8, alignItems: 'center' as const };
    return onPress ? <Pressable key={label} accessibilityRole="link" onPress={onPress} style={s}>{body}</Pressable> : <View key={label} style={s}>{body}</View>;
  };
  const uploadAvatar = act(async () => { const image = await pickAvatar(); if (!image) return; await store.api('/avatar', { image }); store.showToast('Profile photo updated.'); await store.refresh(); });
  return (
    <Screen bg={colors.purple}>
      <View style={{ flexShrink: 0, paddingTop: 24, paddingRight: 20, paddingBottom: 16, paddingLeft: 16, borderBottomWidth: 2, borderColor: colors.ink, backgroundColor: colors.purple, gap: 14, position: 'relative' }}>
        <IconCircle label="Settings and privacy" onPress={() => go('/settings')} style={{ position: 'absolute', top: 16, right: 16, zIndex: 1 }}><GearIcon /></IconCircle>
        <Row gap={14}>
          <View accessibilityElementsHidden style={{ width: 68, height: 68, borderRadius: 999, borderWidth: 2, borderColor: colors.ink, backgroundColor: colorOf(S.me, S.me), overflow: 'hidden', alignItems: 'center', justifyContent: 'center', ...shadow(3) }}><AvatarFace user={S.me} /></View>
          <View style={{ flex: 1 }}>
            <T accessibilityRole="header" style={{ ...font('display', 800, 28), fontSize: 28, lineHeight: 32 }}>{S.me.name}</T>
            <T style={[type.body14, font('body', 600), { marginTop: 2 }]}>{[S.me.area, cap(interests)].filter(Boolean).join(' · ')}</T>
            <Row gap={8} style={{ marginTop: 8 }}>
              <Pill smText onPress={uploadAvatar}>{S.me.avatar ? 'Change photo' : 'Add photo'}</Pill>
              {S.me.avatar ? <Pill smText onPress={act(async () => { await store.api('/avatar', { remove: true }); store.showToast('Profile photo removed.'); await store.refresh(); })}>Remove</Pill> : null}
            </Row>
          </View>
        </Row>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {stat(been.length, 'Been')}{stat(want.length, 'Want to try')}{stat(S.friends.length, 'Friends', () => go('/friends'))}{stat(S.plans.length, 'Adventures')}
        </View>
      </View>
      <View style={{ flex: 1, backgroundColor: colors.white }}>
        <Seg options={[['been', 'Been'], ['want', 'Want to try']]} value={store.ui.ptab} onChange={v => { store.ui.ptab = v; store.bump(); }} style={{ marginTop: 14, marginRight: 20, marginLeft: 16 }} />
        <Row between gap={12} style={{ position: 'relative', zIndex: 2, flexShrink: 0, paddingTop: 14, paddingRight: 20, paddingLeft: 16 }}>
          {store.ui.ptab === 'been'
            ? <Seg compact options={[['recent', 'Recent'], ['rating', 'Rating']]} value={store.ui.psort} onChange={v => { store.ui.psort = v; store.bump(); }} />
            : <T style={type.eyebrow}>Saved in</T>}
          <View style={{ position: 'relative' }}>
            <Pill variant="primary" size="h42" shadow accessibilityLabel="Choose category" accessibilityState={{ expanded: store.ui.catOpen }} onPress={() => { store.ui.catOpen = !store.ui.catOpen; store.bump(); }}>{store.ui.pcat}<CaretIcon /></Pill>
            {store.ui.catOpen ? (
              <View accessibilityRole="menu" style={chrome.listbox}>
                {cats.map(c => (
                  <Pressable key={c} accessibilityRole="menuitem" accessibilityState={{ selected: c === store.ui.pcat }} onPress={() => { store.ui.pcat = c; store.ui.catOpen = false; store.bump(); }} style={[chrome.listItem, c === store.ui.pcat && chrome.listItemOn]}>
                    <T style={{ ...font('body', 700), fontSize: 15 }}>{c}</T>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </View>
        </Row>
        <Content contentStyle={{ paddingTop: 14 }} style={{ zIndex: 1 }} onScrollBeginDrag={() => { if (store.ui.catOpen) { store.ui.catOpen = false; store.bump(); } }}>
          <View style={{ gap: 10 }} accessibilityLabel={store.ui.ptab === 'been' ? (store.ui.psort === 'rating' ? 'Your ratings, highest first' : 'Your ratings, most recent first') : 'Your want to try list'}>
            {items.length ? items.map(x => (
              <Card key={x.p.id} pad="rowPad" row gap={12} onPress={() => goPlace(x.p.id)}>
                <View style={{ flex: 1 }}>
                  <Row gap={8}><T style={{ ...font('body', 700), fontSize: 16, lineHeight: 22, flexShrink: 1 }}>{x.p.name}</T><PlaceTag p={x.p} /></Row>
                  <T style={type.meta12}>{meta([x.p.area, price(x.p), x.review?.date ? `Reviewed ${reviewDate(x.review.date)}` : ''])}</T>
                </View>
                {x.rating != null ? <Score value={x.rating} size="s44" /> : <BookmarkIcon on />}
              </Card>
            )) : <EmptyCard title={store.ui.ptab === 'been' ? 'Nothing rated here yet' : 'Nothing saved here yet'} body={store.ui.ptab === 'been' ? 'Log something you tried and it lands here, sorted by your rating.' : 'Tap Want to try on a friend’s pick to save it.'} />}
          </View>
          <T style={[type.meta12, { textAlign: 'center', marginTop: 24 }]}>
            Venue data © <T accessibilityRole="link" style={[type.meta12, { textDecorationLine: 'underline', color: colors.ink }]} onPress={() => Linking.openURL('https://www.openstreetmap.org/copyright')}>OpenStreetMap contributors</T> (ODbL) · Photos and maps © Google
          </T>
        </Content>
      </View>
      <TabBar active="you" />
    </Screen>
  );
}
