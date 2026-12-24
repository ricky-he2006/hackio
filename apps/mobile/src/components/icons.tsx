/** Icons, path-for-path from the `I` table in public/app.js and the inline SVGs in docs/mocks. */
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { colors } from '@/theme';

const INK = colors.ink;
type P = { color?: string; size?: number };
const line = (d: string, color: string = INK, width = 2.25) => <Path d={d} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" />;

export const BackIcon = ({ flip = false }: { flip?: boolean }) => (
  <Svg width={20} height={20} viewBox="0 0 20 20" style={flip ? { transform: [{ scaleX: -1 }] } : undefined}>{line('M12.5 4L6.5 10l6 6')}</Svg>
);
export const CloseIcon = () => <Svg width={20} height={20} viewBox="0 0 20 20">{line('M5 5l10 10M15 5L5 15')}</Svg>;
export const SendIcon = () => <Svg width={18} height={18} viewBox="0 0 18 18">{line('M9 14V4M5 8l4-4 4 4')}</Svg>;
export const CheckIcon = () => <Svg width={16} height={16} viewBox="0 0 16 16">{line('M3 8.5l3 3 7-7', colors.greenInk)}</Svg>;
export const ArrowIcon = () => <Svg width={16} height={16} viewBox="0 0 16 16">{line('M2.5 8h9M8.5 4.5L12 8l-3.5 3.5', colors.orangeInk)}</Svg>;
export const SpinIcon = () => (
  <Svg width={16} height={16} viewBox="0 0 16 16"><Circle cx={8} cy={8} r={5} fill="none" stroke={colors.muted} strokeWidth={1.75} strokeDasharray="3 2" /></Svg>
);
export const LockIcon = () => (
  <Svg width={14} height={14} viewBox="0 0 14 14">
    <Rect x={2.5} y={6} width={9} height={6.5} rx={1.5} fill="none" stroke={colors.muted} strokeWidth={1.5} />
    <Path d="M4.5 6V4.5a2.5 2.5 0 015 0V6" fill="none" stroke={colors.muted} strokeWidth={1.5} />
  </Svg>
);
export const HeartIcon = ({ on }: { on: boolean }) => (
  <Svg width={18} height={18} viewBox="0 0 18 18">
    <Path d="M9 15.5S2.5 11.6 2.5 6.9A3.4 3.4 0 019 5a3.4 3.4 0 016.5 1.9C15.5 11.6 9 15.5 9 15.5z" fill={on ? colors.coral : 'none'} stroke={INK} strokeWidth={1.75} strokeLinejoin="round" />
  </Svg>
);
export const CommentIcon = () => (
  <Svg width={18} height={18} viewBox="0 0 18 18"><Path d="M3 4.5h12v8H8l-3.5 2.5v-2.5H3z" fill="none" stroke={INK} strokeWidth={1.75} strokeLinejoin="round" /></Svg>
);
export const BookmarkIcon = ({ on }: { on: boolean }) => (
  <Svg width={14} height={16} viewBox="0 0 14 16"><Path d="M2.5 2h9v12L7 11l-4.5 3z" fill={on ? INK : 'none'} stroke={INK} strokeWidth={1.75} strokeLinejoin="round" /></Svg>
);
export const AddFriendIcon = () => (
  <Svg width={20} height={20} viewBox="0 0 20 20">
    <Circle cx={8} cy={7} r={3.25} fill="none" stroke={INK} strokeWidth={2} />
    {line('M2.5 17c.6-3 2.8-4.5 5.5-4.5s4.9 1.5 5.5 4.5M15.5 6v5M13 8.5h5', INK, 2)}
  </Svg>
);
export const SearchIcon = ({ color = INK }: P) => (
  <Svg width={18} height={18} viewBox="0 0 18 18"><Circle cx={8} cy={8} r={5.5} fill="none" stroke={color} strokeWidth={2} />{line('M12 12l4 4', color, 2)}</Svg>
);
export const PlusIcon = () => <Svg width={14} height={14} viewBox="0 0 14 14">{line('M7 2v10M2 7h10', INK, 2.5)}</Svg>;
export const PlusBigIcon = () => <Svg width={24} height={24} viewBox="0 0 24 24">{line('M12 5v14M5 12h14', INK, 2.75)}</Svg>;
export const XIcon = () => <Svg width={12} height={12} viewBox="0 0 12 12">{line('M3 3l6 6M9 3L3 9', INK, 2)}</Svg>;
export const ShareIcon = () => <Svg width={16} height={16} viewBox="0 0 16 16">{line('M8 10V2.5M5 5.5l3-3 3 3M3 9v4h10V9', INK, 1.75)}</Svg>;
export const QrIcon = () => (
  <Svg width={16} height={16} viewBox="0 0 16 16">
    <Rect x={2} y={2} width={5} height={5} fill="none" stroke={INK} strokeWidth={1.5} />
    <Rect x={9} y={2} width={5} height={5} fill="none" stroke={INK} strokeWidth={1.5} />
    <Rect x={2} y={9} width={5} height={5} fill="none" stroke={INK} strokeWidth={1.5} />
    <Path d="M9.5 9.5h2v2h-2zM12 12h2v2h-2z" fill={INK} />
  </Svg>
);
export const CaretIcon = () => <Svg width={14} height={14} viewBox="0 0 14 14">{line('M3 5l4 4 4-4')}</Svg>;
export const ChevronIcon = () => <Svg width={16} height={16} viewBox="0 0 16 16">{line('M6 3.5L10.5 8 6 12.5', INK, 2)}</Svg>;
export const LoopIcon = () => (
  <Svg width={28} height={28} viewBox="0 0 28 28">{line('M14 4a10 10 0 019.5 7M24 7.5l-.5 3.5-3.5-.5M14 24a10 10 0 01-9.5-7M4 20.5l.5-3.5 3.5.5')}</Svg>
);
export const BellIcon = () => (
  <Svg width={20} height={20} viewBox="0 0 20 20">
    <G scale={0.8333}>{line('M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0', INK, 2.2)}</G>
  </Svg>
);
/** Settings, as drawn in the v1 mocks (You.dc.html): a circle with eight rays. */
/** A cog: eight teeth around a hole. */
const COG = (() => {
  const at = (deg: number, r: number) => `${(12 + r * Math.cos((deg * Math.PI) / 180)).toFixed(2)} ${(12 + r * Math.sin((deg * Math.PI) / 180)).toFixed(2)}`;
  return `M${Array.from({ length: 8 }, (_, i) => i * 45).flatMap(a => [at(a - 14, 7.4), at(a - 9, 10.4), at(a + 9, 10.4), at(a + 14, 7.4)]).join('L')}Z`;
})();
export const SettingsIcon = () => (
  <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
    <Path d={COG} stroke={INK} strokeWidth={2} strokeLinejoin="round" />
    <Circle cx={12} cy={12} r={3} stroke={INK} strokeWidth={2} />
  </Svg>
);
/** A door with an arrow leaving it. */
export const LogOutIcon = () => (
  <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
    <Path d="M10 3.5H5.5a1.5 1.5 0 00-1.5 1.5v14a1.5 1.5 0 001.5 1.5H10M10 12h10.5M16.5 8l4 4-4 4" stroke={INK} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);
export const GearIcon = () => (
  <Svg width={20} height={20} viewBox="0 0 20 20">
    <G scale={0.8333}>
      {line('M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z', INK, 2.2)}
      <Circle cx={12} cy={12} r={3} fill="none" stroke={INK} strokeWidth={2.2} />
    </G>
  </Svg>
);
export const MusicIcon = () => (
  <Svg width={18} height={18} viewBox="0 0 18 18">
    <Path d="M6.5 13V4l7-1.5V11.5" fill="none" stroke={INK} strokeWidth={1.75} strokeLinejoin="round" />
    <Circle cx={5} cy={13} r={2} fill="none" stroke={INK} strokeWidth={1.75} />
    <Circle cx={12} cy={11.5} r={2} fill="none" stroke={INK} strokeWidth={1.75} />
  </Svg>
);
export const PinIcon = () => (
  <Svg width={18} height={18} viewBox="0 0 18 18">
    <Path d="M9 16s5-4.6 5-8.5A5 5 0 004 7.5C4 11.4 9 16 9 16z" fill="none" stroke={INK} strokeWidth={1.75} />
    <Circle cx={9} cy={7.5} r={1.75} fill={INK} />
  </Svg>
);
export const PlayIcon = () => (
  <Svg width={18} height={18} viewBox="0 0 18 18">
    <Rect x={2.5} y={4} width={13} height={10} rx={1.5} fill="none" stroke={INK} strokeWidth={1.75} />
    <Path d="M7.5 7v4l3.5-2z" fill={INK} />
  </Svg>
);

/* ---- v1 mock icons (docs/mocks) ---- */
export const CoinIcon = ({ size = 20 }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Circle cx={12} cy={12} r={10} fill={colors.yellow} stroke={INK} strokeWidth={2} />
    <Circle cx={12} cy={12} r={5.5} fill="none" stroke={INK} strokeWidth={2} />
  </Svg>
);
export const FlameIcon = ({ size = 16 }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path d="M12 2c1.2 4.2 6 6.4 6 12a6 6 0 01-12 0c0-3 1.8-5 3.2-6.2 0 2 .8 3.4 2.2 3.4 0-3.8-1-6 .6-9.2z" fill={colors.coral} stroke={INK} strokeWidth={2} strokeLinejoin="round" />
  </Svg>
);
/** Plain accept / remove / add marks (no circle), per the mocks. */
export const DoneMark = ({ size = 28 }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24"><Path d="M5 12l5 5 9-10" fill="none" stroke={colors.greenInk} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" /></Svg>
);
export const RemoveMark = ({ size = 24 }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24"><Path d="M6 6l12 12M18 6L6 18" fill="none" stroke={colors.redInk} strokeWidth={3.2} strokeLinecap="round" /></Svg>
);
export const AddMark = ({ size = 26 }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24"><Path d="M12 5v14M5 12h14" fill="none" stroke={colors.greenInk} strokeWidth={3.2} strokeLinecap="round" /></Svg>
);
