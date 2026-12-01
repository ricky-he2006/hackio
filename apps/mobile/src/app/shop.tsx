/** Coin shop (docs/mocks/Shop.dc.html): coins in the header; Coins / Achievements / Shop+ tabs; a carousel showing three
 *  cards at a time with snapping and page dots, seasonal first; then "Earn it, can't buy it". Paid items are out of
 *  scope for v1, so Shop+ says so. */
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import type { Item } from '@/api/types';
import { CompanionFigure, BackgroundArt, type Species } from '@/components/Companion';
import { Screen } from '@/components/chrome';
import { CoinIcon, BackIcon } from '@/components/icons';
import { T } from '@/components/ui';
import { loadRewards, type Rewards } from '@/lib/rewards';
import { back } from '@/nav';
import { store, useAction, useStore } from '@/store';
import { colors, font } from '@/theme';

const INK = colors.ink, CARD = 112, GAP = 10;
const TIER: Record<string, [string, string]> = { seasonal: ['Seasonal', '#9CC8FF'], common: ['Common', '#E4E1DA'], uncommon: ['Uncommon', '#9CC8FF'], rare: ['Rare', '#F6A8CC'] };
const lock = <Svg width={16} height={16} viewBox="0 0 24 24" fill="none"><Rect x={5} y={11} width={14} height={10} rx={2} stroke={INK} strokeWidth={2.4} /><Path d="M8 11V7a4 4 0 018 0v4" stroke={INK} strokeWidth={2.4} /></Svg>;

export default function ShopScreen() {
  const { S } = useStore();
  const act = useAction();
  const [rw, setRw] = useState<Rewards | null>(null);
  const [tab, setTab] = useState<'coins' | 'achievements' | 'plus'>('coins');
  const [page, setPage] = useState(0);
  const load = useCallback(() => { loadRewards().then(setRw).catch(e => store.showToast(e.message)); }, []);
  useFocusEffect(load);
  if (!S) return null;
  const c = S.me.companion;
  const shop = (rw?.shop || []).map(s => ({ ...s, item: S.catalog.find(i => i.id === s.id)! })).filter(s => s.item);
  const pages = Math.max(1, Math.ceil(shop.length / 3));
  const locked = (rw?.achievements || []).filter(a => !a.earned && a.itemId);

  const buy = (item: Item) => {
    const go = act(async () => { await store.api('/shop/buy', { itemId: item.id }); await store.refresh(); load(); store.showToast(`${item.name} is yours. Wear it from Items.`); });
    const msg = `${item.name} for ${item.price} coins?`;
    if (Platform.OS === 'web') { if (globalThis.confirm?.(msg)) go(); return; }
    Alert.alert('Buy this?', msg, [{ text: 'Cancel', style: 'cancel' }, { text: 'Buy', onPress: go }]);
  };
  const preview = (item: Item, size: number) => item.kind === 'background'
    ? <View style={{ width: size, height: size, borderRadius: 12, overflow: 'hidden', borderWidth: 2, borderColor: INK }}><BackgroundArt background={item.art.background} size={size - 4} /></View>
    : c ? <CompanionFigure species={c.species as Species} color={c.color} accent={item.art.accent || c.accent} accessory={item.art.accessory} size={size} /> : null;

  return (
    <Screen bg={colors.white}>
      <View style={{ height: 64, flexShrink: 0, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: 2, borderColor: INK }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={back} style={{ width: 44, height: 44, borderRadius: 99, borderWidth: 2, borderColor: INK, backgroundColor: colors.paper, alignItems: 'center', justifyContent: 'center' }}><BackIcon /></Pressable>
        <T accessibilityRole="header" style={{ flex: 1, ...font('display', 800, 26), fontSize: 26, lineHeight: 30 }}>Shop</T>
        {rw ? <View accessibilityLabel={`${rw.balance} coins`} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><CoinIcon size={22} /><T style={{ ...font('body', 800), fontSize: 18 }}>{rw.balance}</T></View> : null}
      </View>
      <ScrollView contentContainerStyle={{ paddingVertical: 14, gap: 14 }}>
        <View accessibilityRole="tablist" style={{ marginHorizontal: 16, flexDirection: 'row', borderWidth: 2, borderColor: INK, borderRadius: 99, padding: 3, gap: 2 }}>
          {([['coins', 'Coins'], ['achievements', 'Achievements'], ['plus', 'Shop+']] as const).map(([v, label]) => (
            <Pressable key={v} accessibilityRole="tab" accessibilityState={{ selected: tab === v }} onPress={() => setTab(v)} style={{ flex: 1, height: 34, borderRadius: 99, alignItems: 'center', justifyContent: 'center', backgroundColor: tab === v ? INK : 'transparent' }}>
              <T style={{ ...font('body', tab === v ? 700 : 600), fontSize: 14, color: tab === v ? colors.white : INK }}>{label}</T>
            </Pressable>
          ))}
        </View>

        {tab === 'coins' ? (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={(CARD + GAP) * 3} decelerationRate="fast" contentContainerStyle={{ gap: GAP, paddingTop: 14, paddingBottom: 10, paddingHorizontal: 16 }}
              onScroll={e => setPage(Math.round(e.nativeEvent.contentOffset.x / ((CARD + GAP) * 3)))} scrollEventThrottle={32}>
              {shop.map(({ item, owned }) => {
                const [tier, tierBg] = TIER[item.seasonal ? 'seasonal' : item.rarity || 'common'];
                return (
                  <View key={item.id} style={{ position: 'relative', width: CARD, height: 214, borderWidth: 2, borderColor: INK, borderRadius: 16, backgroundColor: item.seasonal ? '#DDEFFC' : colors.paper, boxShadow: `3px 3px 0px ${INK}`, paddingVertical: 10, paddingHorizontal: 8, alignItems: 'center', gap: 4 }}>
                    {item.seasonal ? <View style={{ position: 'absolute', top: -11, left: 8, transform: [{ rotate: '-3deg' }], backgroundColor: colors.coral, borderWidth: 2, borderColor: INK, borderRadius: 99, paddingHorizontal: 6 }}><T style={{ ...font('body', 800), fontSize: 10, lineHeight: 15 }}>SEASONAL</T></View> : null}
                    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>{preview(item, 80)}</View>
                    <T style={{ ...font('display', 700, 14), fontSize: 14, lineHeight: 17, textAlign: 'center' }} numberOfLines={2}>{item.name}</T>
                    <View style={{ borderWidth: 2, borderColor: INK, borderRadius: 99, paddingHorizontal: 8, backgroundColor: tierBg }}><T style={{ ...font('body', 800), fontSize: 11, lineHeight: 15 }}>{tier}</T></View>
                    <Pressable accessibilityRole="button" accessibilityLabel={owned ? `${item.name}: owned` : `Buy ${item.name} for ${item.price} coins`} disabled={owned} onPress={() => buy(item)}
                      style={{ alignSelf: 'stretch', height: 36, marginTop: 4, borderWidth: 2, borderColor: INK, borderRadius: 10, backgroundColor: owned ? colors.lav1 : colors.white, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                      {owned ? <T style={{ ...font('body', 800), fontSize: 14 }}>Owned</T> : <><CoinIcon size={16} /><T style={{ ...font('body', 800), fontSize: 14 }}>{item.price}</T></>}
                    </Pressable>
                  </View>
                );
              })}
            </ScrollView>
            <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6 }} accessibilityElementsHidden>
              {Array.from({ length: pages }, (_, i) => <View key={i} style={{ width: i === page ? 22 : 8, height: 8, borderRadius: 99, borderWidth: 2, borderColor: INK, backgroundColor: i === page ? INK : colors.white }} />)}
            </View>
            {locked.length ? (
              <View style={{ marginHorizontal: 16, gap: 8 }}>
                <T style={{ ...font('body', 700), fontSize: 13, letterSpacing: 0.78, textTransform: 'uppercase' }}>Earn it, can’t buy it</T>
                {locked.map(a => (
                  <View key={a.id} style={{ borderWidth: 2, borderStyle: 'dashed', borderColor: INK, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <View style={{ width: 36, height: 36, borderWidth: 2, borderColor: INK, borderRadius: 99, backgroundColor: '#E4E1DA', alignItems: 'center', justifyContent: 'center' }}>{lock}</View>
                    <View style={{ flex: 1 }}>
                      <T style={{ ...font('body', 700), fontSize: 15 }}>{a.name}: {S.catalog.find(i => i.id === a.itemId)?.name.toLowerCase()}</T>
                      <T style={{ fontSize: 13, color: colors.muted }}>{a.description}{a.progress ? ` · ${a.progress} of ${a.count}` : ''}</T>
                    </View>
                  </View>
                ))}
              </View>
            ) : null}
          </>
        ) : tab === 'achievements' ? (
          <View style={{ marginHorizontal: 16, gap: 8 }}>
            {(rw?.achievements || []).map(a => (
              <View key={a.id} style={{ borderWidth: 2, borderStyle: a.earned ? 'solid' : 'dashed', borderColor: INK, borderRadius: 14, backgroundColor: a.earned ? colors.lav1 : colors.white, paddingVertical: 10, paddingHorizontal: 12, gap: 6 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                  <T style={{ ...font('body', 700), fontSize: 15 }}>{a.name}</T>
                  <T style={{ ...font('body', 700), fontSize: 13, color: a.earned ? colors.greenInk : colors.muted }}>{a.earned ? 'Earned' : `${a.progress} of ${a.count}`}</T>
                </View>
                <T style={{ fontSize: 13, color: colors.muted }}>{a.earned && a.detail ? a.detail : a.description}{a.paired ? ' · both of you earn it' : ''}</T>
                {!a.earned ? <View style={{ height: 8, borderWidth: 2, borderColor: INK, borderRadius: 99, overflow: 'hidden' }}><View style={{ width: `${(a.progress / a.count) * 100}%`, height: '100%', backgroundColor: colors.yellow }} /></View> : null}
              </View>
            ))}
          </View>
        ) : (
          <View style={{ marginHorizontal: 16, borderWidth: 2, borderStyle: 'dashed', borderColor: INK, borderRadius: 14, padding: 16, gap: 6 }}>
            <T style={{ ...font('body', 700), fontSize: 15 }}>Shop+ isn’t open yet</T>
            <T style={{ fontSize: 14, color: colors.muted }}>Paid cosmetics will live here, separate from everything you earn. Nothing here is for sale in this version.</T>
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}
