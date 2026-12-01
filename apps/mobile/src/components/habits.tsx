/** Pieces from docs/mocks/You.dc.html and CheckIn.dc.html: segmented bars (no count text), the rewards card, and habit
 *  rows (name with a flame streak, red ✗ to skip, green ✓ to check in; plain icons, no circle). */
import { Pressable, View } from 'react-native';
import { CoinIcon, FlameIcon, DoneMark, RemoveMark } from './icons';
import { T } from './ui';
import { goal, type Bar, type Habit } from '@/lib/rewards';
import { colors, font } from '@/theme';

const INK = colors.ink;

/** 7 blocks weekly (purple), 30 monthly (yellow). */
export function SegBar({ bar, color, label }: { bar: Bar; color: string; label: string }) {
  const weekly = bar.blocks <= 7;
  return (
    <View accessibilityRole="image" accessibilityLabel={`${label}: ${bar.filled} of ${bar.blocks}`} style={{ flexDirection: 'row', gap: weekly ? 4 : 2 }}>
      {Array.from({ length: bar.blocks }, (_, i) => (
        <View key={i} style={{ flex: 1, height: 16, borderWidth: 2, borderColor: INK, borderRadius: weekly ? 5 : 3, backgroundColor: i < bar.filled ? color : colors.white }} />
      ))}
    </View>
  );
}

export function RewardsCard({ week, month, onPress, ready }: { week: Bar; month: Bar; onPress?: () => void; ready?: boolean }) {
  return (
    <Pressable accessibilityRole={onPress ? 'button' : undefined} accessibilityLabel={ready ? 'A reward is ready to pick' : 'Rewards'} onPress={onPress}
      style={{ borderWidth: 2, borderColor: INK, borderRadius: 16, backgroundColor: colors.paper, boxShadow: `4px 4px 0px ${INK}`, paddingVertical: 14, paddingHorizontal: 12, gap: 12 }}>
      {ready ? <View style={{ position: 'absolute', top: -11, right: 12, transform: [{ rotate: '4deg' }], backgroundColor: colors.green, borderWidth: 2, borderColor: INK, borderRadius: 99, paddingHorizontal: 8 }}><T style={{ ...font('body', 800), fontSize: 11, lineHeight: 16 }}>PICK YOUR REWARD</T></View> : null}
      <View style={{ gap: 6 }}><T style={{ ...font('body', 700), fontSize: 14 }}>Weekly reward</T><SegBar bar={week} color={colors.purple} label="Weekly reward" /></View>
      <View style={{ gap: 6 }}><T style={{ ...font('body', 700), fontSize: 14 }}>Monthly reward</T><SegBar bar={month} color={colors.yellow} label="Monthly reward" /></View>
    </Pressable>
  );
}

export function HabitRow({ h, onDone, onSkip, busy }: { h: Habit; onDone: () => void; onSkip: () => void; busy?: boolean }) {
  const done = h.today === 'done', skipped = h.today === 'skip';
  return (
    <View style={{ borderWidth: 2, borderColor: INK, borderRadius: 14, backgroundColor: done ? colors.lav1 : colors.paper, paddingVertical: 10, paddingRight: 10, paddingLeft: 14, flexDirection: 'row', alignItems: 'center', gap: 10, opacity: skipped ? 0.6 : 1 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <T style={{ ...font('body', 700), fontSize: 16, lineHeight: 21, flexShrink: 1 }}>{h.name}</T>
          {h.streak ? <View accessibilityLabel={`${h.streak} streak`} style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}><FlameIcon size={16} /><T style={{ ...font('body', 800), fontSize: 14 }}>{h.streak}</T></View> : null}
        </View>
        <T style={{ fontSize: 13, lineHeight: 17, color: colors.muted }}>{goal(h)}{h.with.length ? ` · with ${h.with.map(w => w.name).join(', ')}` : ''}{done ? ' · done today' : skipped ? ' · skipped today' : ''}</T>
      </View>
      {done ? null : (
        <>
          <Pressable accessibilityRole="button" accessibilityLabel={`Skip ${h.name}`} disabled={busy || skipped} onPress={onSkip} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', opacity: skipped ? 0.3 : 1 }}><RemoveMark size={24} /></Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={`Did ${h.name}`} disabled={busy} onPress={onDone} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><DoneMark size={28} /></Pressable>
        </>
      )}
    </View>
  );
}

/** Coins as an icon and a number, never a boxed stat. */
export const Coins = ({ n, size = 20, fs = 15 }: { n: number; size?: number; fs?: number }) => (
  <View accessibilityLabel={`${n} coins`} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><CoinIcon size={size} /><T style={{ ...font('body', 800), fontSize: fs }}>{n}</T></View>
);
