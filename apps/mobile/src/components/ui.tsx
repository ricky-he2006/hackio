/**
 * Primitives that replace the web app's CSS classes one-to-one (.btn, .pill, .chip, .card, .sticker, .av, .score, ...).
 * Values are copied from public/styles.css; see src/theme.ts for the tokens.
 */
import { Children, isValidElement, useEffect, useState, type ReactNode } from 'react';
import { Animated, Image, Pressable, StyleSheet, Text, View, type PressableProps, type StyleProp, type TextProps, type TextStyle, type ViewStyle } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { absolute } from '@/api/client';
import type { User } from '@/api/types';
import { colors, font, radii, scoreColor, shadow, type } from '@/theme';
import { ArrowIcon, CheckIcon, LockIcon, SpinIcon } from './icons';
import { CompanionFigure, type Species } from './Companion';
import { store } from '@/store';

/* ---------------- Text ---------------- */
export function T({ style, ...rest }: TextProps) {
  return <Text {...rest} style={[base.text, style]} />;
}
/** Wraps bare strings in <T> so children can mix icons and text, as HTML does. */
export function inline(children: ReactNode, style?: StyleProp<TextStyle>) {
  const parts = Children.toArray(children);
  if (parts.every(c => typeof c === 'string' || typeof c === 'number')) return <T style={style}>{parts.join('')}</T>;
  return parts.map((c, i) => (typeof c === 'string' || typeof c === 'number' ? <T key={i} style={style}>{c}</T> : isValidElement(c) ? c : null));
}

/* ---------------- Buttons ---------------- */
type BtnVariant = 'default' | 'primary' | 'lav' | 'dashed' | 'selected';
type BtnSize = 'base' | 'lg' | 'md' | 'h48' | 'h50' | 'h44' | 'h40';
export interface BtnProps extends Omit<PressableProps, 'style' | 'children'> {
  children: ReactNode;
  variant?: BtnVariant;
  size?: BtnSize;
  /** `.row > .btn`: share the row equally. */
  flex?: boolean;
  /** `.btn.fit`: size to content. */
  fit?: boolean;
  shadow?: boolean;
  smText?: boolean;
  textStyle?: StyleProp<TextStyle>;
  style?: StyleProp<ViewStyle>;
}
const BTN_H: Record<BtnSize, [number, number]> = { base: [46, 15], lg: [54, 17], md: [52, 16], h48: [48, 15], h50: [50, 16], h44: [44, 14], h40: [40, 13] };
export function Btn({ children, variant = 'default', size = 'base', flex, fit, shadow: sh, smText, textStyle, style, disabled, ...rest }: BtnProps) {
  const [h, fs] = BTN_H[size];
  const raised = variant === 'primary' || variant === 'selected' || sh;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      {...rest}
      style={({ pressed }) => [
        base.btn,
        { height: h, borderRadius: size === 'h40' ? 10 : 12 },
        variant === 'primary' && { backgroundColor: colors.purple },
        variant === 'selected' && { backgroundColor: colors.purple },
        variant === 'lav' && { backgroundColor: colors.lav1 },
        variant === 'dashed' && { borderStyle: 'dashed', backgroundColor: 'transparent' },
        raised && shadow(3),
        pressed && !disabled && { transform: [{ translateX: 2 }, { translateY: 2 }], boxShadow: `1px 1px 0px ${colors.ink}` },
        flex && { flexGrow: 1, flexShrink: 1, flexBasis: 0 },
        fit && { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', paddingHorizontal: 16 },
        disabled && { opacity: 0.55 },
        style,
      ]}
    >
      {inline(children, [base.btnText, { fontSize: smText ? 14 : fs }, textStyle])}
    </Pressable>
  );
}

type PillVariant = 'default' | 'primary' | 'ghost' | 'requested' | 'text';
export interface PillProps extends Omit<PressableProps, 'style' | 'children'> {
  children: ReactNode;
  variant?: PillVariant;
  size?: 'base' | 'h36' | 'h44' | 'h42';
  shadow?: boolean;
  pad14?: boolean;
  smText?: boolean;
  style?: StyleProp<ViewStyle>;
}
export function Pill({ children, variant = 'default', size = 'base', shadow: sh, pad14, smText, style, disabled, ...rest }: PillProps) {
  const sizing: ViewStyle & { fs: number } =
    size === 'h36' ? { height: 36, fs: 13 } : size === 'h44' ? { height: 44, paddingHorizontal: 14, fs: 14 } : size === 'h42' ? { height: 42, paddingLeft: 16, paddingRight: 14, fs: 15 } : { height: 34, fs: 13 };
  const { fs, ...box } = sizing;
  const txt: TextStyle[] = [base.pillText, { fontSize: smText ? 14 : fs }];
  if (variant === 'requested') txt.push({ color: colors.muted2 });
  if (variant === 'text') txt.push({ fontSize: 14, textDecorationLine: 'underline' });
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || variant === 'requested'}
      {...rest}
      style={({ pressed }) => [
        base.pill,
        box,
        pad14 && { paddingHorizontal: 14 },
        variant === 'primary' && { backgroundColor: colors.purple },
        variant === 'ghost' && { borderColor: 'transparent', backgroundColor: 'transparent', paddingHorizontal: 10 },
        variant === 'requested' && { borderStyle: 'dashed', borderColor: colors.muted, backgroundColor: 'transparent' },
        variant === 'text' && { borderWidth: 0, backgroundColor: 'transparent', paddingHorizontal: 12, height: 36 },
        sh && shadow(3),
        pressed && { opacity: 0.85 },
        disabled && variant !== 'requested' && { opacity: 0.55 },
        style,
      ]}
    >
      {inline(children, txt)}
    </Pressable>
  );
}

export function Chip({ children, pressed: on, size = 'base', dashed, style, ...rest }: Omit<PressableProps, 'style' | 'children'> & { children: ReactNode; pressed?: boolean; size?: 'base' | 'h34'; dashed?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!on }}
      {...rest}
      style={[base.chip, size === 'h34' && { height: 34, paddingHorizontal: 12 }, dashed && { borderStyle: 'dashed', backgroundColor: 'transparent' }, on && { backgroundColor: colors.ink }, style]}
    >
      {inline(children, [base.chipText, dashed && font('body', 700), on && { color: colors.paper, ...font('body', 700) }])}
    </Pressable>
  );
}

export function LabelPill({ children, onPress, style }: { children: ReactNode; onPress?: () => void; style?: StyleProp<ViewStyle> }) {
  const body = <T style={base.labelPillText}>{children}</T>;
  return onPress ? (
    <Pressable accessibilityRole="button" onPress={onPress} style={[base.labelPill, style]}>{body}</Pressable>
  ) : (
    <View style={[base.labelPill, style]}>{body}</View>
  );
}
export function TypeTag({ label, bg }: { label: string; bg: string }) {
  return <View style={[base.typetag, { backgroundColor: bg }]}><T style={base.typetagText}>{label}</T></View>;
}

/* ---------------- Stickers ---------------- */
export type Tone = 'coral' | 'yellow' | 'green' | 'gray';
const TONE: Record<Tone, string> = { coral: colors.coral, yellow: colors.yellow, green: colors.green, gray: colors.gray };
export function Sticker({ text, tone = 'coral', tilt, isStatic, lg, style }: { text: string; tone?: Tone; tilt?: number; isStatic?: boolean; lg?: boolean; style?: StyleProp<ViewStyle> }) {
  const deg = tilt ?? (isStatic ? -2 : 4);
  return (
    <View
      pointerEvents="none"
      style={[
        base.sticker,
        isStatic ? { position: 'relative', top: 0, right: 0, alignSelf: 'flex-start' } : null,
        { backgroundColor: TONE[tone], transform: [{ rotate: `${deg}deg` }] },
        tone === 'gray' && { borderColor: colors.muted2 },
        lg && { paddingVertical: 3 },
        style,
      ]}
    >
      <T style={[base.stickerText, lg && { fontSize: 12, lineHeight: 16 }, tone === 'gray' && { color: colors.muted2 }]}>{text.toUpperCase()}</T>
    </View>
  );
}

/* ---------------- Cards ---------------- */
export interface CardProps {
  children?: ReactNode;
  pad?: 'pad' | 'pad14' | 'pad16' | 'rowPad' | 'none';
  radius?: 14 | 16 | 18;
  bg?: string;
  sh?: 2 | 3 | 4 | 5;
  row?: boolean;
  gap?: number;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  /** Secondary action (report, etc.). Also offered to VoiceOver as a named action, since long-press is hidden. */
  onLongPress?: () => void;
  longPressLabel?: string;
  accessibilityLabel?: string;
}
const PAD: Record<NonNullable<CardProps['pad']>, ViewStyle> = { pad: { padding: 12 }, pad14: { paddingVertical: 12, paddingHorizontal: 14 }, pad16: { padding: 16 }, rowPad: { paddingVertical: 8, paddingHorizontal: 12 }, none: {} };
export function Card({ children, pad = 'none', radius = 14, bg = colors.paper, sh, row, gap, style, onPress, onLongPress, longPressLabel, accessibilityLabel }: CardProps) {
  const s: StyleProp<ViewStyle> = [base.card, PAD[pad], { borderRadius: radius, backgroundColor: bg }, sh ? shadow(sh) : null, row ? { flexDirection: 'row', alignItems: 'center' } : null, gap != null ? { gap } : null, style];
  const a11y = onLongPress ? { accessibilityActions: [{ name: 'longpress', label: longPressLabel || 'More' }], onAccessibilityAction: (e: { nativeEvent: { actionName: string } }) => { if (e.nativeEvent.actionName === 'longpress') onLongPress(); } } : {};
  if (onPress || onLongPress) return <Pressable accessibilityRole={onPress ? 'button' : undefined} accessibilityLabel={accessibilityLabel} onPress={onPress} onLongPress={onLongPress} {...a11y} style={({ pressed }) => [s, pressed && !!onPress && { opacity: 0.9 }]}>{children}</Pressable>;
  return <View accessibilityLabel={accessibilityLabel} style={s}>{children}</View>;
}

/* ---------------- Layout helpers ---------------- */
export const Row = ({ children, gap = 0, style, wrap, top, between, base: baseline }: { children?: ReactNode; gap?: number; style?: StyleProp<ViewStyle>; wrap?: boolean; top?: boolean; between?: boolean; base?: boolean }) => (
  <View style={[{ flexDirection: 'row', alignItems: top ? 'flex-start' : baseline ? 'baseline' : 'center', gap }, wrap && { flexWrap: 'wrap' }, between && { justifyContent: 'space-between' }, style]}>{children}</View>
);
export const Col = ({ children, gap = 0, style }: { children?: ReactNode; gap?: number; style?: StyleProp<ViewStyle> }) => <View style={[{ gap }, style]}>{children}</View>;
export const Grow = ({ children, style }: { children?: ReactNode; style?: StyleProp<ViewStyle> }) => <View style={[{ flex: 1, minWidth: 0 }, style]}>{children}</View>;

/* ---------------- Avatars ---------------- */
export function Silhouette() {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 32 32" style={{ opacity: 0.45 }}>
      <Circle cx={16} cy={12} r={6.2} fill={colors.ink} />
      <Path d="M3.5 33c0-7.2 5.6-12.4 12.5-12.4S28.5 25.8 28.5 33z" fill={colors.ink} />
    </Svg>
  );
}
/** The person's face: their companion when they have one (the avatar is the assistant), else their photo, else a silhouette. */
export function AvatarFace({ user }: { user?: User | null }) {
  if (user?.companion) return <CompanionFigure crop species={user.companion.species as Species} color={user.companion.color} accent={user.companion.accent} accessory={store.snap.S?.catalog.find(i => i.id === user.companion?.accessory)?.art.accessory} size="100%" />;
  return user?.avatar ? <Image source={{ uri: absolute(user.avatar) }} style={{ width: '100%', height: '100%' }} /> : <Silhouette />;
}
export function Av({ user, size = 34, bg, dashed, style }: { user?: User | null; size?: number; bg: string; dashed?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[base.av, { width: size, height: size, backgroundColor: user?.companion ? colors.lav1 : bg }, dashed && { borderStyle: 'dashed', borderColor: colors.muted, backgroundColor: colors.paper }, style]}>
      <AvatarFace user={user} />
    </View>
  );
}
export function AvStack({ users, size = 30, overlap = -8, colorFor }: { users: User[]; size?: number; overlap?: number; colorFor: (u: User) => string }) {
  return (
    <View style={{ flexDirection: 'row', flexShrink: 0 }}>
      {users.map((u, i) => <Av key={u.id + i} user={u} size={size} bg={colorFor(u)} style={i ? { marginLeft: overlap } : null} />)}
    </View>
  );
}

/* ---------------- Score ---------------- */
type ScoreSize = 'base' | 's44' | 's62' | 's68';
const SCORE: Record<ScoreSize, [number, number, boolean]> = { base: [46, 17, false], s44: [44, 16, false], s62: [62, 22, true], s68: [68, 26, true] };
export function Score({ value, size = 'base', label = 'Score' }: { value: number | null | undefined; size?: ScoreSize; label?: string }) {
  const [d, fs, sh] = SCORE[size];
  const empty = value == null;
  return (
    <View
      accessibilityLabel={empty ? 'Not rated yet' : `${label} ${Number(value).toFixed(1)}`}
      style={[base.score, { width: d, height: d }, empty ? { borderStyle: 'dashed', backgroundColor: 'transparent' } : { backgroundColor: scoreColor(value!) }, sh && shadow(3)]}
    >
      <T style={[{ ...font('display', 800, fs), fontSize: fs }, empty && { color: colors.muted }]}>{empty ? '–' : Number(value).toFixed(1)}</T>
    </View>
  );
}

/* ---------------- Rows with icons ---------------- */
export const CheckRow = ({ children }: { children: ReactNode }) => <View style={base.check}><CheckIcon />{inline(children, base.checkText)}</View>;
export const CounterRow = ({ children }: { children: ReactNode }) => <View style={base.check}><ArrowIcon />{inline(children, [base.checkText, { ...font('body', 700), color: colors.orangeInk }])}</View>;
export const SpinRow = ({ children }: { children: ReactNode }) => <View style={base.check}><Spinner />{inline(children, [base.checkText, { color: colors.muted }])}</View>;
export const LockNote = ({ children }: { children: ReactNode }) => <View style={[base.check, { marginTop: 2 }]}><LockIcon /><T style={[type.meta, { flex: 1 }]}>{children}</T></View>;
function Spinner() {
  const [spin] = useState(() => new Animated.Value(0));
  useEffect(() => { const a = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 2400, useNativeDriver: true })); a.start(); return () => a.stop(); }, [spin]);
  return <Animated.View style={{ transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }}><SpinIcon /></Animated.View>;
}
export function Thinking({ text }: { text: string }) {
  const [dots] = useState(() => [new Animated.Value(0), new Animated.Value(0), new Animated.Value(0)]);
  useEffect(() => {
    const loops = dots.map((v, i) => Animated.loop(Animated.sequence([Animated.delay(i * 150), Animated.timing(v, { toValue: 1, duration: 500, useNativeDriver: true }), Animated.timing(v, { toValue: 0, duration: 500, useNativeDriver: true })])));
    loops.forEach(l => l.start());
    return () => loops.forEach(l => l.stop());
  }, [dots]);
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={text} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      {dots.map((v, i) => <Animated.View key={i} style={{ width: 7, height: 7, borderRadius: 999, backgroundColor: colors.ink, opacity: v.interpolate({ inputRange: [0, 1], outputRange: [1, 0.35] }), transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -4] }) }] }} />)}
      <T style={{ ...font('body', 400), fontSize: 14, color: colors.muted, marginLeft: 6 }}>{text}</T>
    </View>
  );
}

/* ---------------- Misc blocks ---------------- */
export const Eyebrow = ({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) => <T accessibilityRole="header" style={[type.eyebrow, style]}>{children}</T>;
export const Issue = ({ children }: { children: ReactNode }) => <View style={base.issue}><T style={type.body14}>{children}</T></View>;
export const Warn = ({ children }: { children: ReactNode }) => <T style={{ ...font('body', 600), fontSize: 12, lineHeight: 16, color: colors.orangeInk }}>{children}</T>;
export const DashedTop = ({ children, gap = 8 }: { children: ReactNode; gap?: number }) => <View style={{ borderTopWidth: 2, borderStyle: 'dashed', borderColor: colors.ink, paddingTop: 12, gap }}>{children}</View>;
export function DividerOr({ label = 'or' }: { label?: string } = {}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }} accessibilityElementsHidden>
      <View style={{ flex: 1, borderTopWidth: 2, borderStyle: 'dashed', borderColor: colors.ink, opacity: 0.35 }} />
      <T style={{ ...font('body', 600), fontSize: 13, color: colors.muted }}>{label}</T>
      <View style={{ flex: 1, borderTopWidth: 2, borderStyle: 'dashed', borderColor: colors.ink, opacity: 0.35 }} />
    </View>
  );
}
export function EmptyCard({ title, body, children }: { title: string; body?: string; children?: ReactNode }) {
  return (
    <Card style={{ paddingVertical: 18, paddingHorizontal: 16, alignItems: 'center', gap: 8 }}>
      <T style={[type.h19, { textAlign: 'center' }]}>{title}</T>
      {body ? <T style={[type.meta, { textAlign: 'center' }]}>{body}</T> : null}
      {children}
    </Card>
  );
}

/** Segmented control (`.seg`). */
export function Seg<V extends string>({ options, value, onChange, style, compact }: { options: [V, string][]; value: V; onChange: (v: V) => void; style?: StyleProp<ViewStyle>; compact?: boolean }) {
  return (
    <View accessibilityRole="tablist" style={[base.seg, style]}>
      {options.map(([v, label]) => {
        const on = v === value;
        return (
          <Pressable key={v} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onChange(v)} style={[compact ? base.segBtnCompact : base.segBtn, on && { backgroundColor: colors.ink }]}>
            <T style={[{ ...font('body', on ? 700 : 600), fontSize: compact ? 13 : 15 }, on && { color: colors.paper }]}>{label}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Lightweight confirm-on-press state, used where the web used `el.disabled = true`. */
export function useBusy() {
  const [busy, setBusy] = useState(false);
  const run = (fn: () => Promise<unknown>) => async () => { if (busy) return; setBusy(true); try { await fn(); } finally { setBusy(false); } };
  return [busy, run] as const;
}

export const base = StyleSheet.create({
  text: { ...font('body', 400), color: colors.ink, fontSize: 16 },
  btn: { paddingHorizontal: 14, borderWidth: 2, borderColor: colors.ink, backgroundColor: colors.paper, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, flexGrow: 0, flexShrink: 0, minWidth: 0 },
  btnText: { ...font('body', 700), color: colors.ink, textAlign: 'center' },
  pill: { paddingHorizontal: 12, borderRadius: radii.pill, borderWidth: 2, borderColor: colors.ink, backgroundColor: colors.paper, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, flexShrink: 0, alignSelf: 'flex-start' },
  pillText: { ...font('body', 700), color: colors.ink },
  chip: { height: 36, flexShrink: 0, paddingHorizontal: 14, borderRadius: radii.pill, borderWidth: 2, borderColor: colors.ink, backgroundColor: colors.paper, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  chipText: { ...font('body', 600), fontSize: 13, color: colors.ink },
  labelPill: { paddingVertical: 5, paddingHorizontal: 10, borderWidth: 2, borderColor: colors.ink, borderRadius: 18, backgroundColor: colors.paper, alignSelf: 'flex-start', maxWidth: '100%', flexShrink: 1 },
  labelPillText: { ...font('body', 600), fontSize: 13, color: colors.ink },
  typetag: { paddingVertical: 1, paddingHorizontal: 8, borderWidth: 1.5, borderColor: colors.ink, borderRadius: radii.pill },
  typetagText: { ...font('body', 700), fontSize: 11, lineHeight: 15 },
  sticker: { position: 'absolute', top: -11, right: 12, borderWidth: 2, borderColor: colors.ink, borderRadius: radii.pill, paddingVertical: 2, paddingHorizontal: 10, zIndex: 1 },
  stickerText: { ...font('body', 700), fontSize: 11, lineHeight: 15, letterSpacing: 0.44 },
  card: { position: 'relative', backgroundColor: colors.paper, borderWidth: 2, borderColor: colors.ink, borderRadius: 14 },
  av: { flexShrink: 0, borderRadius: radii.pill, borderWidth: 2, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  score: { flexShrink: 0, borderRadius: radii.pill, borderWidth: 2, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  check: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  checkText: { fontSize: 14, lineHeight: 20, flexShrink: 1 },
  issue: { backgroundColor: colors.coralTint, borderWidth: 2, borderColor: colors.ink, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 14 },
  seg: { flexShrink: 0, padding: 3, borderWidth: 2, borderColor: colors.ink, borderRadius: radii.pill, backgroundColor: colors.paper, flexDirection: 'row' },
  segBtn: { flex: 1, height: 38, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  // No `flex` here: on native, `flex: 1` overrides flexGrow/flexBasis and collapses the buttons.
  segBtnCompact: { height: 38, paddingHorizontal: 9, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
});
