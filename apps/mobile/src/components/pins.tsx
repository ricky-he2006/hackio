/** The Scene's stickers: a friend's face with their score, a numbered bubble for a group, a small dot for places friends
 *  haven't been to. Padding leaves room for the hard shadow, since Google clips a marker to its view. */
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { Kind, ScenePlace } from '@/lib/scene';
import { colorOf } from '@/lib/format';
import { colors, font, scoreColor, shadow } from '@/theme';
import { BookmarkIcon } from './icons';
import { Av, T } from './ui';

const INK = colors.ink;
export const KIND_COLOR: Record<Kind, string> = { food: colors.coral, coffee: colors.yellow, bar: colors.purple, live: '#F6A8CC', outdoors: colors.green, other: colors.blue };
const GLYPH: Record<Kind, string> = {
  food: 'M2.5 2v3a2 2 0 004 0V2M4.5 7v7M12.5 14V2c-2.2 1.2-2.7 4-2.5 7h2.5',
  coffee: 'M3 5h8v5a3 3 0 01-3 3H6a3 3 0 01-3-3zM11 6.5h1.5a1.5 1.5 0 010 3.5H11',
  bar: 'M3 3h10L8 8.5zM8 8.5V13M5.5 13.5h5',
  live: 'M6 12V4l7-1.5v8M6 12a2 1.7 0 11-1-1.5M13 10.5a2 1.7 0 11-1-1.5',
  outdoors: 'M8 14v-4M8 2L3.5 10h9z',
  other: 'M8 3.5v9M3.5 8h9',
};
export const KindGlyph = ({ kind, size = 16 }: { kind: Kind; size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 16 16"><Path d={GLYPH[kind]} fill="none" stroke={INK} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" /></Svg>
);

export function DotPin({ kind }: { kind: Kind }) {
  const d = 26;
  return (
    <View style={{ padding: 4 }}>
      <View style={{ width: d, height: d, borderRadius: d / 2, borderWidth: 2, borderColor: INK, backgroundColor: KIND_COLOR[kind], alignItems: 'center', justifyContent: 'center', ...shadow(2) }}><KindGlyph kind={kind} size={14} /></View>
    </View>
  );
}
/** Several places too close together to draw apart. `quiet`: none of them rated by friends, drawn smaller so friends'
 *  picks stand out. A plain bubble, because the disco ball means Adventures. */
export function GroupPin({ count, quiet }: { count: number; quiet?: boolean }) {
  const d = quiet ? 28 : 42;
  return (
    <View style={{ padding: 4 }}>
      <View style={{ minWidth: d, height: d, paddingHorizontal: 4, borderRadius: d / 2, borderWidth: 2, borderColor: INK, backgroundColor: quiet ? colors.paper : colors.yellow, alignItems: 'center', justifyContent: 'center', ...shadow(quiet ? 2 : 3) }}>
        <T style={{ ...font('body', 800), fontSize: quiet ? 12 : 17, lineHeight: quiet ? 15 : 21 }}>{count > 99 ? '99+' : count}</T>
      </View>
    </View>
  );
}
export function PlacePin({ p, saved, selected }: { p: ScenePlace; saved: boolean; selected: boolean }) {
  const d = selected ? 54 : 40, who = p.top?.author, score = p.friendScore ?? p.myRating;
  return (
    <View style={{ width: d + 28, alignItems: 'center', paddingTop: 10 }}>
      <View style={{ width: d, height: d, borderRadius: d / 2, borderWidth: selected ? 3 : 2, borderColor: INK, overflow: 'hidden', backgroundColor: KIND_COLOR[p.kind], alignItems: 'center', justifyContent: 'center' }}>
        {who ? <Av user={who} size={d - 2} bg={colorOf(who)} style={{ borderWidth: 0 }} /> : <KindGlyph kind={p.kind} size={d * 0.5} />}
      </View>
      <Svg width={18} height={12} viewBox="0 0 18 12" style={{ marginTop: -2 }}><Path d="M2 0L9 10L16 0Z" fill={selected ? colors.purple : INK} stroke={INK} strokeWidth={2} strokeLinejoin="round" /></Svg>
      {score != null ? (
        <View style={{ position: 'absolute', top: 2, right: 0, minWidth: 30, height: 22, paddingHorizontal: 4, borderRadius: 11, borderWidth: 2, borderColor: INK, backgroundColor: scoreColor(score), alignItems: 'center', justifyContent: 'center' }}>
          <T style={{ ...font('body', 800), fontSize: 11, lineHeight: 14 }}>{score.toFixed(1)}</T>
        </View>
      ) : null}
      {saved ? <View style={{ position: 'absolute', top: 4, left: 2, width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: INK, backgroundColor: colors.yellow, alignItems: 'center', justifyContent: 'center' }}><View style={{ transform: [{ scale: 0.7 }] }}><BookmarkIcon on /></View></View> : null}
    </View>
  );
}
