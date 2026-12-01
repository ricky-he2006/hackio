/** Placeholder companion art, ported shape for shape from docs/mocks/Companion.dc.html. One shared round body for every
 *  species, so accessories fit all of them. Temporary until hand-drawn art replaces it (no AI-generated art). */
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import type { Companion as CompanionData, Item } from '@/api/types';
import { colors } from '@/theme';

export type Species = 'blob' | 'bear' | 'bunny' | 'frog' | 'duck' | 'pup';
export const SPECIES: [Species, string][] = [['blob', 'Blob'], ['bear', 'Bear'], ['bunny', 'Bunny'], ['frog', 'Frog'], ['duck', 'Duck'], ['pup', 'Pup']];
export const COMPANION_COLORS: [string, string][] = [['#B79CFF', 'Lavender'], ['#FFD666', 'Yellow'], ['#79D18A', 'Green'], ['#9CC8FF', 'Blue'], ['#F6A8CC', 'Pink'], ['#FFB86B', 'Orange']];
export const speciesName = (s: string) => SPECIES.find(x => x[0] === s)?.[1].toLowerCase() || s;

const INK = colors.ink, PINK = '#F6A8CC';

export interface CompanionArt { species: Species; color: string; accent?: string; accessory?: string | null }

/** The companion. `crop` frames just the head and shoulders for round avatars. */
export function CompanionFigure({ species, color, accent = '#FF6F59', accessory, size = 160, crop, label }: CompanionArt & { size?: number | string; crop?: boolean; label?: string }) {
  const a = accessory || 'none', s = species;
  const eyes = s !== 'frog' && a !== 'shades', smile = s !== 'duck';
  return (
    <Svg viewBox={crop ? '12 20 96 96' : '0 0 120 120'} width={size} height={size} accessibilityLabel={label} accessible={!!label}>
      {s === 'bear' ? <G><Circle cx={32} cy={38} r={13} fill={color} stroke={INK} strokeWidth={3} /><Circle cx={88} cy={38} r={13} fill={color} stroke={INK} strokeWidth={3} /><Circle cx={32} cy={38} r={5} fill={INK} opacity={0.25} /><Circle cx={88} cy={38} r={5} fill={INK} opacity={0.25} /></G> : null}
      {s === 'bunny' ? <G><Ellipse cx={44} cy={26} rx={9} ry={22} fill={color} stroke={INK} strokeWidth={3} /><Ellipse cx={76} cy={26} rx={9} ry={22} fill={color} stroke={INK} strokeWidth={3} /><Ellipse cx={44} cy={28} rx={3.5} ry={13} fill={PINK} /><Ellipse cx={76} cy={28} rx={3.5} ry={13} fill={PINK} /></G> : null}
      {s === 'frog' ? <G><Circle cx={40} cy={40} r={14} fill={color} stroke={INK} strokeWidth={3} /><Circle cx={80} cy={40} r={14} fill={color} stroke={INK} strokeWidth={3} /><Circle cx={40} cy={40} r={7} fill="#FFFFFF" stroke={INK} strokeWidth={2} /><Circle cx={80} cy={40} r={7} fill="#FFFFFF" stroke={INK} strokeWidth={2} /><Circle cx={41} cy={41} r={3.5} fill={INK} /><Circle cx={81} cy={41} r={3.5} fill={INK} /></G> : null}
      {s === 'blob' ? <G><Path d="M60 34 L60 14" stroke={INK} strokeWidth={3} fill="none" /><Path d="M60 18 Q70 6 80 12 Q72 22 60 18 Z" fill="#79D18A" stroke={INK} strokeWidth={2.5} /></G> : null}
      {s === 'duck' ? <Path d="M52 34 Q56 18 62 30 Q66 20 70 34" fill="none" stroke={INK} strokeWidth={3} /> : null}
      {s === 'pup' ? <G><Ellipse cx={24} cy={64} rx={10} ry={20} fill={color} stroke={INK} strokeWidth={3} transform="rotate(18 24 64)" /><Ellipse cx={96} cy={64} rx={10} ry={20} fill={color} stroke={INK} strokeWidth={3} transform="rotate(-18 96 64)" /></G> : null}
      <Ellipse cx={60} cy={70} rx={40} ry={36} fill={color} stroke={INK} strokeWidth={3} />
      <Ellipse cx={60} cy={86} rx={22} ry={13} fill="#FFFFFF" opacity={0.45} />
      <Circle cx={38} cy={78} r={5} fill={PINK} opacity={0.8} />
      <Circle cx={82} cy={78} r={5} fill={PINK} opacity={0.8} />
      {eyes ? <G><Circle cx={47} cy={66} r={4.5} fill={INK} /><Circle cx={73} cy={66} r={4.5} fill={INK} /><Circle cx={48.5} cy={64.5} r={1.5} fill="#FFFFFF" /><Circle cx={74.5} cy={64.5} r={1.5} fill="#FFFFFF" /></G> : null}
      {smile ? <Path d="M54 77 Q60 83 66 77" fill="none" stroke={INK} strokeWidth={3} strokeLinecap="round" /> : null}
      {s === 'duck' ? <Ellipse cx={60} cy={79} rx={11} ry={6} fill="#FFB86B" stroke={INK} strokeWidth={2.5} /> : null}
      {a === 'beanie' ? <G><Path d="M22 56 Q22 26 60 26 Q98 26 98 56 Z" fill={accent} stroke={INK} strokeWidth={3} /><Rect x={20} y={50} width={80} height={11} rx={5} fill={accent} stroke={INK} strokeWidth={3} /><Circle cx={60} cy={22} r={7} fill={colors.paper} stroke={INK} strokeWidth={3} /></G> : null}
      {a === 'headphones' ? <G><Path d="M20 70 Q20 26 60 26 Q100 26 100 70" fill="none" stroke={INK} strokeWidth={6} /><Rect x={12} y={60} width={16} height={24} rx={6} fill={accent} stroke={INK} strokeWidth={3} /><Rect x={92} y={60} width={16} height={24} rx={6} fill={accent} stroke={INK} strokeWidth={3} /></G> : null}
      {a === 'shades' ? <G><Rect x={34} y={58} width={22} height={13} rx={5} fill={INK} /><Rect x={64} y={58} width={22} height={13} rx={5} fill={INK} /><Path d="M56 63 L64 63" stroke={INK} strokeWidth={3} /></G> : null}
      {a === 'jacket' ? <G><Path d="M28 92 Q30 78 44 80 L60 92 L76 80 Q90 78 92 92 Q86 104 60 106 Q34 104 28 92 Z" fill={accent} stroke={INK} strokeWidth={3} /><Path d="M60 92 L60 106" stroke={INK} strokeWidth={3} /></G> : null}
      {a === 'cap' ? <G><Path d="M24 52 Q24 28 60 28 Q96 28 96 52 Z" fill={accent} stroke={INK} strokeWidth={3} /><Path d="M60 52 L108 52 Q108 60 98 60 L60 60 Z" fill={accent} stroke={INK} strokeWidth={3} /></G> : null}
    </Svg>
  );
}

/** Background art behind the companion. "disco" is the tile from the You mock; the others follow the same style. */
export function BackgroundArt({ background, size }: { background?: string | null; size: number }) {
  const b = background || 'lavender';
  return (
    <Svg width={size} height={size} viewBox="0 0 96 96" style={{ position: 'absolute', left: 0, top: 0 }} accessibilityElementsHidden>
      {b === 'disco' ? <G><Rect width={96} height={96} fill={INK} /><Path d="M20 0 L4 96 L36 96 Z" fill="#FFD666" opacity={0.35} /><Path d="M76 0 L60 96 L92 96 Z" fill={PINK} opacity={0.35} /><Rect x={0} y={80} width={96} height={16} fill="#FF6F59" /></G> : null}
      {b === 'lavender' ? <G><Rect width={96} height={96} fill={colors.lav1} /><Rect x={0} y={80} width={96} height={16} fill={colors.lav2} /></G> : null}
      {b === 'sunny' ? <G><Rect width={96} height={96} fill="#CFE6FF" /><Circle cx={78} cy={18} r={11} fill="#FFD666" stroke={INK} strokeWidth={2} /><Rect x={0} y={80} width={96} height={16} fill="#79D18A" /></G> : null}
      {b === 'park' ? <G><Rect width={96} height={96} fill="#E8F6E4" /><Circle cx={14} cy={58} r={14} fill="#79D18A" stroke={INK} strokeWidth={2} /><Circle cx={84} cy={52} r={16} fill="#79D18A" stroke={INK} strokeWidth={2} /><Rect x={0} y={80} width={96} height={16} fill="#4FAE66" /></G> : null}
      {b === 'confetti' ? <G><Rect width={96} height={96} fill="#FFF0C2" /><Rect x={10} y={14} width={8} height={8} fill="#FF6F59" stroke={INK} strokeWidth={1.5} transform="rotate(20 14 18)" /><Circle cx={78} cy={20} r={5} fill="#79D18A" stroke={INK} strokeWidth={1.5} /><Rect x={70} y={44} width={7} height={7} fill="#B79CFF" stroke={INK} strokeWidth={1.5} transform="rotate(45 73 47)" /><Circle cx={18} cy={50} r={4} fill="#9CC8FF" stroke={INK} strokeWidth={1.5} /><Rect x={0} y={80} width={96} height={16} fill="#FFD666" /></G> : null}
      {b === 'gold' ? <G><Rect width={96} height={96} fill="#FFD666" /><Circle cx={48} cy={30} r={22} fill="#FFF0C2" opacity={0.7} /><Rect x={0} y={80} width={96} height={16} fill="#FFB86B" /></G> : null}
      {b === 'stage' ? <G><Rect width={96} height={96} fill="#3A2A6E" /><Path d="M30 0 L10 80 L50 80 Z" fill="#FFFDF7" opacity={0.18} /><Path d="M66 0 L46 80 L86 80 Z" fill="#FFFDF7" opacity={0.18} /><Rect x={0} y={80} width={96} height={16} fill={INK} /></G> : null}
    </Svg>
  );
}

/** Resolve item ids (from the catalog) to the art they draw. */
export function artFor(c: CompanionData, catalog: Item[] | undefined) {
  const find = (id: string | null) => (id ? catalog?.find(i => i.id === id) : undefined);
  const acc = find(c.accessory);
  // An item can carry its own color (Red cap, Gold cans); otherwise the companion's accent.
  return { accessory: acc?.art.accessory ?? null, background: find(c.background)?.art.background ?? null, accent: acc?.art.accent ?? c.accent };
}

/** A companion wearing what it has on (accessory art and color from the catalog). */
export function Wearing({ c, catalog, size, crop, label }: { c: CompanionData; catalog: Item[] | undefined; size: number | string; crop?: boolean; label?: string }) {
  const art = artFor(c, catalog);
  return <CompanionFigure species={c.species as Species} color={c.color} accent={art.accent} accessory={art.accessory} size={size} crop={crop} label={label} />;
}

/** The You-mock tile: companion standing on its background, 2px ink border, radius 18, hard shadow. */
export function CompanionTile({ companion, catalog, size = 96, style }: { companion: CompanionData; catalog: Item[] | undefined; size?: number; style?: StyleProp<ViewStyle> }) {
  const art = artFor(companion, catalog);
  return (
    <View style={[{ width: size, height: size, flexShrink: 0, borderWidth: 2, borderColor: INK, borderRadius: 18, overflow: 'hidden', backgroundColor: INK, boxShadow: `3px 3px 0px ${INK}` }, style]}>
      <BackgroundArt background={art.background} size={size - 4} />
      <View style={{ position: 'absolute', left: 2 * (size / 96), top: 4 * (size / 96) }}>
        <CompanionFigure species={companion.species as Species} color={companion.color} accent={art.accent} accessory={art.accessory} size={size * 88 / 96} label={`${companion.name} the ${speciesName(companion.species)}`} />
      </View>
    </View>
  );
}
