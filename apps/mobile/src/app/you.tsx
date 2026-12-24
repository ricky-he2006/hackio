/** Your profile. Header and tabs follow docs/mocks/You.dc.html; Habits (Phase 6) and Taste (Phase 4) tabs join later,
 *  Tabs: Places (Been and Want to try) / Habits (once unlocked) / Items / Taste. */
import { Linking, Pressable, View } from 'react-native';
import { PlaceTag } from '@/components/blocks';
import { Content, IconCircle, Screen, TabBar, styles as chrome } from '@/components/chrome';
import { BookmarkIcon, CaretIcon, LogOutIcon, SettingsIcon } from '@/components/icons';
import { AvatarFace, Card, EmptyCard, Pill, Row, Score, Seg, T } from '@/components/ui';
import { CompanionTile, speciesName } from '@/components/Companion';
import { ItemGrid } from '@/components/items';
import { Coins, HabitRow, RewardsCard } from '@/components/habits';
import { checkIn, habitsUnlocked, loadRewards, skip, type Rewards } from '@/lib/rewards';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { colorOf, group, meta, price, reviewDate } from '@/lib/format';
import { go, openPlace } from '@/nav';
import { confirmLogOut, logOut as endSession } from '@/actions';
import { useAction, useStore, store } from '@/store';
import { colors, font, shadow, type } from '@/theme';
import type { Place, Review } from '@/api/types';

const CATS = ['Eat & Drink', 'Places', 'Live Events', 'Music', 'Movies & TV', 'Books', 'Products'];

export default function ProfileScreen() {
  const { S } = useStore();
  const logOut = useAction()(endSession);
  const [rw, setRw] = useState<Rewards | null>(null);
  const [busy, setBusy] = useState(false);
  const reload = useCallback(() => { loadRewards().then(setRw).catch(() => {}); }, []);
  useFocusEffect(reload);
  if (!S) return null;
  // A link to the Habits tab (calendar, reminder) always works, even before the rewards load.
  const habits = store.ui.ptab === 'habits' || habitsUnlocked(S.plans, rw);
  type Item = { p: Place; rating?: number; review?: Review };
  const been: Item[] = S.myReviews.map(review => ({ p: review.place, rating: review.rating, review })).filter(x => x.p);
  const want: Item[] = S.savedPlaces.map(p => ({ p }));
  const extra = [...new Set([...been, ...want].map(x => group(x.p)))].filter(g => !CATS.includes(g));
  const cats = [...CATS, ...extra];
  const items = (store.ui.ptab === 'been' ? been : want).filter(x => group(x.p) === store.ui.pcat).sort((a, b) => {
    if (store.ui.ptab === 'been' && store.ui.psort === 'rating') return (b.rating ?? 0) - (a.rating ?? 0) || String(b.review?.date || '').localeCompare(String(a.review?.date || ''));
    return String(b.review?.date || '').localeCompare(String(a.review?.date || '')) || (b.rating ?? 0) - (a.rating ?? 0);
  });
  return (
    <Screen bg={colors.purple}>
      <View style={{ flexShrink: 0, backgroundColor: colors.purple, borderBottomWidth: 2, borderColor: colors.ink, padding: 16, flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        {S.me.companion ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${S.me.companion.name}`} onPress={() => go('/companion')}>
            <CompanionTile companion={S.me.companion} catalog={S.catalog} size={96} />
          </Pressable>
        ) : (
          <View accessibilityElementsHidden style={{ width: 68, height: 68, borderRadius: 999, borderWidth: 2, borderColor: colors.ink, backgroundColor: colorOf(S.me, S.me), overflow: 'hidden', alignItems: 'center', justifyContent: 'center', ...shadow(3) }}><AvatarFace user={S.me} /></View>
        )}
        <View style={{ flex: 1, gap: 4 }}>
          <T accessibilityRole="header" style={{ ...font('display', 800, 28), fontSize: 28, lineHeight: 30 }}>{S.me.name}</T>
          {S.me.companion ? <T style={{ ...font('body', 600), fontSize: 14, lineHeight: 18 }}>with <T style={font('body', 700)}>{S.me.companion.name}</T> the {speciesName(S.me.companion.species)}</T> : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 2 }}>
            {rw && habits ? <Pressable accessibilityRole="link" accessibilityLabel={`${rw.balance} coins, open shop`} onPress={() => go('/shop')}><Coins n={rw.balance} /></Pressable> : null}
            <T accessibilityRole="link" onPress={() => go('/friends')} style={{ ...font('body', 700), fontSize: 15, lineHeight: 20, textDecorationLine: 'underline' }}>{S.friends.length} friend{S.friends.length === 1 ? '' : 's'}</T>
          </View>
        </View>
        <View style={{ alignSelf: 'flex-start', gap: 10 }}>
          <IconCircle label="Settings and privacy" size={42} onPress={() => go('/settings')}><SettingsIcon /></IconCircle>
          <IconCircle label="Log out" size={42} onPress={() => confirmLogOut(logOut)}><LogOutIcon /></IconCircle>
        </View>
      </View>
      <View style={{ flex: 1, backgroundColor: colors.white }}>
        <View accessibilityRole="tablist" style={{ flexDirection: 'row', borderWidth: 2, borderColor: colors.ink, borderRadius: 99, padding: 3, gap: 2, marginTop: 14, marginHorizontal: 16 }}>
          {([['been', 'Places'], ['habits', 'Habits'], ['items', 'Items'], ['taste', 'Taste']] as const).filter(([v]) => v !== 'habits' || habits).map(([v, label]) => {
            const on = store.ui.ptab === v || (v === 'been' && store.ui.ptab === 'want');
            return (
              // Taste opens its own screen, as in the You mock.
              <Pressable key={v} accessibilityRole={v === 'taste' ? 'link' : 'tab'} accessibilityState={{ selected: on }} onPress={() => { if (v === 'taste') { go('/taste'); return; } store.ui.ptab = v; store.ui.catOpen = false; store.bump(); }}
                style={{ flex: 1, height: 34, borderRadius: 99, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? colors.ink : 'transparent' }}>
                <T style={{ ...font('body', on ? 700 : 600), fontSize: 14, color: on ? colors.white : colors.ink }}>{label}</T>
              </Pressable>
            );
          })}
        </View>
        {store.ui.ptab === 'habits' ? (
          <Content gap={12} contentStyle={{ paddingTop: 14 }}>
            {rw ? (
              <>
                <RewardsCard week={rw.bars.week} month={rw.bars.month} ready={rw.offers.length > 0} onPress={rw.offers.length ? () => go(`/reward?offer=${rw.offers[0].id}`) : undefined} />
                <Row between>
                  <T style={{ ...font('body', 700), fontSize: 13, letterSpacing: 0.78, textTransform: 'uppercase' }}>Today</T>
                  <T accessibilityRole="button" onPress={() => go('/habit-new')} style={{ ...font('body', 700), fontSize: 14, textDecorationLine: 'underline' }}>+ New habit</T>
                </Row>
                {rw.habits.length ? rw.habits.map(h => (
                  <HabitRow key={h.id} h={h} busy={busy}
                    onDone={async () => { setBusy(true); try { await checkIn(h); go('/checkin'); reload(); } catch (e: any) { store.showToast(e.message); } finally { setBusy(false); } }}
                    onSkip={async () => { setBusy(true); try { await skip(h); reload(); } catch (e: any) { store.showToast(e.message); } finally { setBusy(false); } }} />
                )) : <EmptyCard title="No habits yet" body="Add something you want to do more: climbing, guitar, seeing live music. Your companion finds time for it." />}
              </>
            ) : <T style={type.meta}>Loading…</T>}
          </Content>
        ) : store.ui.ptab === 'items' ? (
          <Content contentStyle={{ paddingTop: 16 }}>
            {S.me.companion ? (
              <ItemGrid companion={S.me.companion} catalog={S.catalog} owned={S.me.items} showLocked={habits}
                onEquip={async item => { await store.api('/companion/equip', { itemId: item.id }); await store.refresh(); }} />
            ) : <EmptyCard title="No companion yet" body="Create your companion to start collecting items." />}
          </Content>
        ) : (<>
        <Seg options={[['been', 'Been'], ['want', 'Want to try']]} value={store.ui.ptab === 'want' ? 'want' : 'been'} onChange={v => { store.ui.ptab = v; store.bump(); }} style={{ marginTop: 12, marginHorizontal: 16 }} />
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
              <Card key={x.p.id} pad="rowPad" row gap={12} onPress={() => openPlace(x.p)}>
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
        </>)}
      </View>
      <TabBar active="you" />
    </Screen>
  );
}
