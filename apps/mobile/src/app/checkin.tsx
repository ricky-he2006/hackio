/** After checking in (docs/mocks/CheckIn.dc.html): a sheet over a lavender backdrop with the companion peeking out,
 *  coins and streak as icons, the weekly bar, and any achievement just earned. Rewards are shown here, not pushed. */
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Wearing } from '@/components/Companion';
import { SegBar } from '@/components/habits';
import { CoinIcon, FlameIcon } from '@/components/icons';
import { T } from '@/components/ui';
import { lastCheckin } from '@/lib/rewards';
import { back, replace } from '@/nav';
import { useStore } from '@/store';
import Svg, { Path } from 'react-native-svg';
import { colors, font } from '@/theme';

const INK = colors.ink;
const star = <Svg width={20} height={20} viewBox="0 0 24 24" fill="none"><Path d="M12 3l2.6 5.5 6 .8-4.4 4.2 1 6-5.2-2.8-5.2 2.8 1-6L3.4 9.3l6-.8z" stroke={INK} strokeWidth={2.2} /></Svg>;

export default function CheckInScreen() {
  const { S } = useStore();
  const insets = useSafeAreaInsets();
  const last = lastCheckin();
  if (!S || !last) { back(); return null; }
  const { habit, result } = last, ach = result.achievements[0], c = S.me.companion;
  const btn = { flex: 1, height: 50, borderWidth: 2, borderColor: INK, borderRadius: 12, alignItems: 'center' as const, justifyContent: 'center' as const };
  const done = () => (result.offers.length ? replace(`/reward?offer=${result.offers[0]}`) : back());
  return (
    <View style={{ flex: 1, backgroundColor: '#DCD3EC', justifyContent: 'flex-end' }}>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', position: 'relative' }} accessibilityElementsHidden>
        <T style={{ position: 'absolute', top: 120, left: 40, transform: [{ rotate: '-8deg' }], ...font('hand', 700), fontSize: 30, lineHeight: 34 }}>nice one!</T>
        <View style={{ position: 'absolute', top: 96, right: 44, width: 18, height: 18, backgroundColor: colors.yellow, borderWidth: 2, borderColor: INK, transform: [{ rotate: '20deg' }] }} />
        <View style={{ position: 'absolute', top: 170, right: 80, width: 12, height: 12, borderRadius: 99, backgroundColor: colors.coral, borderWidth: 2, borderColor: INK }} />
        <View style={{ position: 'absolute', top: 200, left: 70, width: 14, height: 14, backgroundColor: colors.green, borderWidth: 2, borderColor: INK, transform: [{ rotate: '45deg' }] }} />
        {c ? <View style={{ marginBottom: -18, zIndex: 1 }}><Wearing c={c} catalog={S.catalog} size={150} /></View> : null}
      </View>
      <View style={{ backgroundColor: colors.white, borderTopWidth: 2, borderColor: INK, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 26, paddingHorizontal: 16, paddingBottom: 24 + insets.bottom, gap: 14 }}>
        <View style={{ gap: 4, alignItems: 'center' }}>
          <T accessibilityRole="header" style={{ ...font('display', 800, 28), fontSize: 28, lineHeight: 30, textAlign: 'center' }}>{habit.name}: logged!</T>
          <T style={{ fontSize: 15, lineHeight: 20, color: colors.muted, textAlign: 'center' }}>{`${Math.min(habit.done + 1, habit.target)} of ${habit.target} this ${habit.period}`}</T>
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 28 }}>
          <View accessibilityLabel={`Plus ${result.coins} coins`} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><CoinIcon size={22} /><T style={{ ...font('body', 800), fontSize: 22 }}>+{result.coins}</T></View>
          <View accessibilityLabel={`${habit.name} streak ${result.streak}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><FlameIcon size={22} /><T style={{ ...font('body', 800), fontSize: 22 }}>{result.streak}</T></View>
        </View>
        <View style={{ gap: 6 }}>
          <T style={{ ...font('body', 700), fontSize: 14 }}>{result.offers.length ? 'Weekly reward: full!' : 'Weekly reward'}</T>
          <SegBar bar={result.offers.length ? { ...result.bars.week, filled: 7 } : result.bars.week} color={colors.purple} label="Weekly reward" />
        </View>
        {ach ? (
          <View style={{ position: 'relative', borderWidth: 2, borderColor: INK, borderRadius: 14, backgroundColor: colors.lav1, paddingVertical: 10, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ position: 'absolute', top: -11, right: 12, transform: [{ rotate: '4deg' }], backgroundColor: colors.green, borderWidth: 2, borderColor: INK, borderRadius: 99, paddingHorizontal: 8 }}><T style={{ ...font('body', 800), fontSize: 11, lineHeight: 15 }}>ACHIEVEMENT</T></View>
            <View style={{ width: 40, height: 40, borderWidth: 2, borderColor: INK, borderRadius: 99, backgroundColor: colors.yellow, alignItems: 'center', justifyContent: 'center' }}>{star}</View>
            <View style={{ flex: 1 }}><T style={{ ...font('body', 700), fontSize: 15 }}>{ach.name}</T><T style={{ fontSize: 13, color: '#4A4558' }}>{ach.itemId ? `New item: ${S.catalog.find(i => i.id === ach.itemId)?.name || 'unlocked'}` : 'Unlocked'}</T></View>
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pressable accessibilityRole="button" onPress={() => replace('/shop')} style={[btn, { backgroundColor: colors.paper }]}><T style={{ ...font('body', 700), fontSize: 15 }}>Shop</T></Pressable>
          <Pressable accessibilityRole="button" onPress={done} style={[btn, { backgroundColor: colors.purple, boxShadow: `3px 3px 0px ${INK}` }]}><T style={{ ...font('body', 700), fontSize: 15 }}>{result.offers.length ? 'Pick your reward' : 'Done'}</T></Pressable>
        </View>
      </View>
    </View>
  );
}
