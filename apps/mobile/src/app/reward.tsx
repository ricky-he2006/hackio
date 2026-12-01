/** Weekly reward: pick 1 of 3 (docs/mocks/Reward.dc.html). The selected card is large and straight in front; the other
 *  two are smaller, tilted, and behind. Tapping a side card brings it forward. */
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { CompanionFigure, type Species } from '@/components/Companion';
import { Content, Screen } from '@/components/chrome';
import { T } from '@/components/ui';
import { loadRewards, type Offer } from '@/lib/rewards';
import { back } from '@/nav';
import { store, useAction, useStore } from '@/store';
import { colors, font } from '@/theme';

const INK = colors.ink;

export default function RewardScreen() {
  const { S } = useStore();
  const act = useAction();
  const { offer: offerId } = useLocalSearchParams<{ offer?: string }>();
  const [offer, setOffer] = useState<Offer | null>(null);
  const [pick, setPick] = useState(1);
  useEffect(() => { loadRewards().then(r => setOffer(r.offers.find(o => o.id === offerId) || r.offers[0] || null)).catch(e => store.showToast(e.message)); }, [offerId]);
  if (!S) return null;
  const c = S.me.companion, name = c?.name || 'BMO';
  const items = (offer?.options || []).map(o => ({ ...o, item: S.catalog.find(i => i.id === o.itemId) })).filter(o => o.item);
  const chosen = items[Math.min(pick, items.length - 1)];
  return (
    <Screen bg={colors.white}>
      <Content gap={18} contentStyle={{ paddingTop: 48, paddingHorizontal: 16, paddingBottom: 24, flexGrow: 1 }}>
        <View style={{ gap: 8, alignItems: 'center' }}>
          <View style={{ transform: [{ rotate: '-3deg' }], backgroundColor: colors.yellow, borderWidth: 2, borderColor: INK, borderRadius: 99, paddingVertical: 2, paddingHorizontal: 12 }}>
            <T style={{ ...font('body', 800), fontSize: 12, lineHeight: 16, letterSpacing: 0.48 }}>{offer?.bar === 'month' ? 'MONTHLY REWARD' : 'WEEKLY REWARD'}</T>
          </View>
          <T accessibilityRole="header" style={{ ...font('display', 800, 32), fontSize: 32, lineHeight: 34, letterSpacing: -0.64, textAlign: 'center' }}>Pick one for {name}</T>
          <T style={{ fontSize: 15, lineHeight: 20, color: colors.muted, textAlign: 'center' }}>Picked from what you’ve been into.</T>
        </View>
        <View style={{ flex: 1, minHeight: 300, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
          {!offer ? <T style={{ color: colors.muted }}>No reward waiting right now.</T> : items.map((o, i) => {
            const on = o === chosen, side = i < pick ? -6 : 6;
            return (
              <Pressable key={o.itemId} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${o.item!.name}. ${o.why}`} onPress={() => setPick(i)}
                style={{ zIndex: on ? 2 : 1, width: on ? 180 : 116, height: on ? 270 : 196, marginHorizontal: on ? -14 : 0, transform: [{ rotate: on ? '0deg' : `${side}deg` }], borderWidth: 2, borderColor: INK, borderRadius: 20,
                  backgroundColor: on ? colors.lav1 : colors.paper, boxShadow: on ? `5px 5px 0px ${INK}` : `2px 2px 0px ${INK}`, paddingVertical: 14, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                {c ? <CompanionFigure species={c.species as Species} color={c.color} accent={o.item!.art.accent || c.accent} accessory={o.item!.art.accessory} size={on ? 130 : 72} /> : null}
                <T style={{ ...font('display', 700, on ? 22 : 14), fontSize: on ? 22 : 15, lineHeight: on ? 24 : 17, textAlign: 'center' }}>{o.item!.name}</T>
                <T style={{ fontSize: 12, lineHeight: 15, color: '#4A4558', textAlign: 'center' }}>{o.why}</T>
              </Pressable>
            );
          })}
        </View>
        <T style={{ textAlign: 'center', fontSize: 13, color: colors.muted }}>Tap a card to bring it forward</T>
        <Pressable accessibilityRole="button" disabled={!chosen}
          onPress={act(async () => { await store.api('/rewards/claim', { offerId: offer!.id, itemId: chosen!.itemId }); await store.refresh(); store.showToast(`${chosen!.item!.name} is ${name}’s. Wear it from Items.`); back(); })}
          style={{ height: 54, borderWidth: 2, borderColor: INK, borderRadius: 14, backgroundColor: colors.purple, boxShadow: `4px 4px 0px ${INK}`, alignItems: 'center', justifyContent: 'center', opacity: chosen ? 1 : 0.5 }}>
          <T style={{ ...font('body', 700), fontSize: 18 }}>{chosen ? `Claim ${chosen.item!.name}` : 'Claim'}</T>
        </Pressable>
      </Content>
    </Screen>
  );
}
