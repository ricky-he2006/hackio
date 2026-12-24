/** Screen chrome: shells, headers, tab bar, footers, composers and form fields (`.brandbar`, `.titlebar`, `.tabbar`, ...). */
import { useEffect, useState, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { ActionSheetIOS, Image, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, View, type ScrollViewProps, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import DateTimePicker from '@react-native-community/datetimepicker';
import { colors, font, layout, radii, shadow, type } from '@/theme';
import { useStore, store } from '@/store';
import { back as goBack, tab as goTab, go } from '@/nav';
import { AvatarFace, T, inline } from './ui';
import { BackIcon, BellIcon, CaretIcon, CloseIcon, SearchIcon, SendIcon } from './icons';
import { colorOf, status } from '@/lib/format';

export const discoBall = require('../../assets/disco-ball.png');
export const Ball = ({ size = 26 }: { size?: number }) => <Image source={discoBall} style={{ width: size, height: size }} accessibilityElementsHidden />;

/* ---------------- Shell ---------------- */
/** True while the software keyboard is up. iOS fires the `will` events, so bars move with the keyboard animation. */
export function useKeyboardShown() {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const subs = [
      Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () => setShown(true)),
      Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setShown(false)),
    ];
    return () => subs.forEach(x => x.remove());
  }, []);
  return shown;
}

export function Screen({ children, bg = colors.white, style, edges = ['top'] }: { children: ReactNode; bg?: string; style?: StyleProp<ViewStyle>; edges?: ('top' | 'bottom')[] }) {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[{ flex: 1, backgroundColor: bg, paddingTop: edges.includes('top') ? insets.top : 0, paddingBottom: edges.includes('bottom') ? insets.bottom : 0 }, style]}>
      <View style={{ flex: 1, width: '100%', maxWidth: layout.maxWidth, alignSelf: 'center', backgroundColor: bg }}>{children}</View>
    </KeyboardAvoidingView>
  );
}
/** `.content`: the scrolling body. */
export function Content({ children, gap = 14, style, contentStyle, bottom, scrollRef, ...rest }: ScrollViewProps & { children: ReactNode; gap?: number; contentStyle?: StyleProp<ViewStyle>; bottom?: boolean; scrollRef?: RefObject<ComponentRef<typeof ScrollView> | null> }) {
  return (
    <ScrollView ref={scrollRef} keyboardShouldPersistTaps="handled" style={[{ flex: 1 }, style]} contentContainerStyle={[styles.content, { gap }, bottom && { flexGrow: 1, justifyContent: 'flex-end' }, contentStyle]} {...rest}>
      {children}
    </ScrollView>
  );
}

/* ---------------- Headers ---------------- */
export function IconCircle({ children, onPress, label, size = 44, bg = colors.paper, style }: { children: ReactNode; onPress?: () => void; label: string; size?: number; bg?: string; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={[styles.iconCircle, { width: size, height: size, backgroundColor: bg }, style]}>
      {children}
    </Pressable>
  );
}
export function NotificationButton() {
  const { S } = useStore();
  const n = (S?.notifications || []).filter(x => !store.ui.readNotifications.has(x.unreadKey)).length;
  return (
    <IconCircle label={`Notifications${n ? `, ${n} unread` : ''}`} onPress={() => go('/notifications')} style={{ position: 'relative' }}>
      <BellIcon />
      {n ? <View style={styles.notifDot} accessibilityElementsHidden><T style={{ ...font('body', 800), fontSize: 10, lineHeight: 12 }}>{n > 9 ? '9+' : n}</T></View> : null}
    </IconCircle>
  );
}
export function MeButton() {
  const { S } = useStore();
  if (!S) return null;
  return (
    <IconCircle label="Your profile" onPress={() => goTab('you')} bg={colorOf(S.me, S.me)} style={{ overflow: 'hidden', padding: 0 }}>
      <AvatarFace user={S.me} />
    </IconCircle>
  );
}
export function Brandbar({ right }: { right?: ReactNode }) {
  return (
    <View style={styles.brandbar}>
      <Pressable accessibilityRole="button" accessibilityLabel="Disco, go to chat" onPress={() => goTab('chat')} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Ball size={44} />
        <View>
          <T style={type.wordmark}>Disco</T>
          <T style={type.tagline}>Stress less, party more</T>
        </View>
      </Pressable>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <NotificationButton />
        {right}
      </View>
    </View>
  );
}

export interface TitlebarProps {
  title: ReactNode;
  back?: boolean;
  close?: boolean;
  sub?: string;
  subMuted?: boolean;
  right?: ReactNode;
  variant?: 'default' | 'plain' | 'top' | 'inline';
  size?: 'base' | 't30' | 't24' | 't34';
  eyebrow?: string;
  onBack?: () => void;
}
export function Titlebar({ title, back, close, sub, subMuted, right, variant = 'default', size = 'base', eyebrow, onBack }: TitlebarProps) {
  const showBack = back ?? true;
  const nav = close ? (
    <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onBack ?? goBack} style={styles.back}><CloseIcon /></Pressable>
  ) : showBack ? (
    <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack ?? goBack} style={styles.back}><BackIcon /></Pressable>
  ) : null;
  const titleStyle: StyleProp<TextStyle> = [type.title, size !== 'base' && type[size]];
  const h1 = typeof title === 'string' ? <T accessibilityRole="header" style={[titleStyle, variant === 'inline' && { flex: 1 }]}>{title}</T> : title;
  if (variant === 'inline') return <View style={[styles.titlebar, styles.inline]}>{nav ? <View style={{ marginLeft: 2 }}>{nav}</View> : null}{h1}{right}</View>;
  return (
    <View style={[styles.titlebar, variant === 'plain' && styles.plain, variant === 'top' && { paddingTop: 20 }]}>
      {nav}
      {eyebrow ? <T style={type.eyebrow}>{eyebrow}</T> : null}
      {right ? <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}><View style={{ flex: 1 }}>{h1}</View>{right}</View> : h1}
      {sub ? <T style={subMuted ? type.subtitleMuted : type.subtitle}>{sub}</T> : null}
    </View>
  );
}
/** Title with a muted count, e.g. "Friends 7". */
export const TitleWithCount = ({ title, count }: { title: string; count: number }) => (
  <T accessibilityRole="header" style={type.title}>{title} <T style={{ ...font('display', 800, 20), fontSize: 20, color: colors.muted }}>{count}</T></T>
);

/* ---------------- Tab bar ---------------- */
export type TabName = 'chat' | 'feed' | 'scene' | 'adventures' | 'you';
export function TabBar({ active }: { active: TabName }) {
  const { S } = useStore();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardShown();
  const needsMe = !!S?.plans.some(p => status(p).key === 'ok');
  // Like a native tab bar, stay behind the keyboard so the composer sits directly on it.
  if (keyboard) return null;
  const tabs: [TabName, string][] = [['chat', 'Chat'], ['feed', 'Feed'], ['adventures', 'Adventures'], ['scene', 'Scene'], ['you', 'You']];
  return (
    <View accessibilityRole="tabbar" style={[styles.tabbar, { height: layout.tabbar + insets.bottom, paddingBottom: insets.bottom }]}>
      {tabs.map(([v, l]) => {
        const on = v === active;
        // Making plans is what Disco is for, so Adventures sits in the middle as a disco ball that pops out of the bar.
        if (v === 'adventures') return (
          <Pressable key={v} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={l + (needsMe ? ' (needs you)' : '')} onPress={() => goTab(v)} style={styles.ballTab}>
            <View style={[styles.tabBall, on && { backgroundColor: colors.purple }]}><Ball size={36} />{needsMe ? <View style={[styles.dot, { top: -3, right: -3, width: 14, height: 14 }]} /> : null}</View>
            <T numberOfLines={1} style={{ ...font('body', on ? 800 : 700), fontSize: 11, lineHeight: 14, color: on ? colors.ink : colors.muted }}>{l}</T>
          </Pressable>
        );
        return (
          <Pressable key={v} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={v === 'scene' ? 'Scene, map' : l} onPress={() => goTab(v)} style={styles.tabSlot}>
            <View style={[styles.tab, on && styles.tabActive]}><T numberOfLines={1} style={{ ...font('body', on ? 700 : 600), fontSize: 13, color: on ? colors.ink : colors.muted }}>{l}</T></View>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ---------------- Footer ---------------- */
export function Footbar({ children, col, tight, trio, style }: { children: ReactNode; col?: boolean; tight?: boolean; trio?: boolean; style?: StyleProp<ViewStyle> }) {
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardShown();
  return (
    <View style={[styles.footbar, col && { flexDirection: 'column', gap: 8 }, tight && { paddingTop: 12, paddingBottom: 12 }, trio && { gap: 8 }, { paddingBottom: (tight ? 12 : 20) + (keyboard ? 0 : insets.bottom) }, style]}>
      {children}
    </View>
  );
}

/* ---------------- Inputs ---------------- */
export function Field({ style, paper, ...rest }: TextInputProps & { paper?: boolean }) {
  return <TextInput placeholderTextColor={colors.muted} {...rest} style={[styles.field, paper && { backgroundColor: colors.paper }, style]} />;
}
export function SendButton({ onPress, disabled, size = 48, label = 'Send' }: { onPress: () => void; disabled?: boolean; size?: number; label?: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} style={[styles.send, { width: size, height: size }, disabled && { opacity: 0.55 }]}>
      <SendIcon />
    </Pressable>
  );
}
/** `.composer`: the chat input row above the tab bar. */
/** `last`: the composer is the bottom-most bar (no tab bar under it), so it clears the home indicator itself. */
export function Composer({ value, onChangeText, onSend, placeholder, disabled, label, maxLength = 2000, last }: { value: string; onChangeText: (t: string) => void; onSend: () => void; placeholder: string; disabled?: boolean; label: string; maxLength?: number; last?: boolean }) {
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardShown();
  return (
    <View style={[styles.composer, last && !keyboard && { paddingBottom: 10 + insets.bottom }]}>
      <Field accessibilityLabel={label} value={value} onChangeText={onChangeText} placeholder={placeholder} maxLength={maxLength} autoCorrect autoComplete="off" returnKeyType="send" onSubmitEditing={onSend} />
      <SendButton onPress={onSend} disabled={disabled} />
    </View>
  );
}
export function Search({ value, onChangeText, placeholder, label }: { value: string; onChangeText: (t: string) => void; placeholder: string; label: string }) {
  return (
    <View style={{ position: 'relative', flexShrink: 0 }}>
      <View style={{ position: 'absolute', left: 16, top: 15, zIndex: 1 }} pointerEvents="none"><SearchIcon color={colors.muted} /></View>
      <TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={colors.muted} autoComplete="off" autoCorrect={false} style={styles.search} />
    </View>
  );
}
export function Input({ style, ...rest }: TextInputProps) {
  return <TextInput placeholderTextColor={colors.muted} {...rest} style={[styles.input, style]} />;
}
export function TextArea({ hand, style, ...rest }: TextInputProps & { hand?: boolean }) {
  return <TextInput multiline textAlignVertical="top" placeholderTextColor={colors.muted} {...rest} style={[styles.textarea, hand && styles.hand, style]} />;
}
/** `.form label.lbl`: a small bold label above its control. */
export const Labeled = ({ label, children, style }: { label: string; children: ReactNode; style?: StyleProp<ViewStyle> }) => (
  <View style={[{ gap: 6 }, style]}>
    <T style={{ ...font('body', 700), fontSize: 13, letterSpacing: 0.26 }}>{label}</T>
    {children}
  </View>
);
/** `<select class="select">`: native action sheet on iOS, a simple list sheet elsewhere. */
export function Select<V extends string>({ value, options, onChange, label }: { value: V; options: [V, string][]; onChange: (v: V) => void; label: string }) {
  const [open, setOpen] = useState(false);
  const current = options.find(o => o[0] === value)?.[1] ?? '';
  const pick = () => {
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions({ title: label, options: [...options.map(o => o[1]), 'Cancel'], cancelButtonIndex: options.length }, i => { if (i < options.length) onChange(options[i][0]); });
    } else setOpen(true);
  };
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${current}`} onPress={pick} style={[styles.input, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}>
        <T style={{ fontSize: 15 }} numberOfLines={1}>{current}</T>
        <CaretIcon />
      </Pressable>
      <Modal transparent visible={open} animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(29,26,47,.35)', justifyContent: 'center', padding: 24 }} onPress={() => setOpen(false)}>
          <View style={[styles.listbox, { position: 'relative', top: 0, right: 0, width: '100%' }]}>
            {options.map(([v, l]) => (
              <Pressable key={v} accessibilityRole="menuitem" onPress={() => { onChange(v); setOpen(false); }} style={[styles.listItem, v === value && styles.listItemOn]}>
                <T style={{ ...font('body', 700), fontSize: 15 }}>{l}</T>
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>
    </>
  );
}
/** `<input type="date|time">`. Values are ISO strings ("2026-12-05", "19:00"). */
export function DateTimeField({ mode, value, onChange, label }: { mode: 'date' | 'time'; value: string; onChange: (v: string) => void; label: string }) {
  if (Platform.OS === 'web') return <Input accessibilityLabel={label} value={value} onChangeText={onChange} placeholder={mode === 'date' ? 'YYYY-MM-DD' : 'HH:MM'} />;
  const d = mode === 'date' ? new Date(`${value || new Date().toLocaleDateString('en-CA')}T12:00:00`) : new Date(`2000-01-01T${value || '19:00'}:00`);
  return (
    <View style={[styles.input, { justifyContent: 'center', paddingHorizontal: 6 }]}>
      <DateTimePicker
        accessibilityLabel={label}
        value={d}
        mode={mode}
        display="compact"
        onChange={(_, next) => {
          if (!next) return;
          onChange(mode === 'date' ? next.toLocaleDateString('en-CA') : `${String(next.getHours()).padStart(2, '0')}:${String(next.getMinutes()).padStart(2, '0')}`);
        }}
        style={{ alignSelf: 'flex-start' }}
      />
    </View>
  );
}
/** `.toggle-row label > span`: a checkbox drawn as a pill. */
export function TogglePill({ on, onPress, children, plain, label }: { on: boolean; onPress: () => void; children: ReactNode; plain?: boolean; label?: string }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={label} onPress={onPress} style={[styles.togglePill, plain && { paddingLeft: 12, paddingRight: 12, height: 34 }, on && { backgroundColor: colors.ink }]}>
      {inline(children, [{ ...font('body', 700), fontSize: plain ? 13 : 14 }, on && { color: colors.paper }])}
    </Pressable>
  );
}
/** A labelled checkbox row (`label.check-row` in settings). */
export function CheckRowInput({ on, onPress, title, detail }: { on: boolean; onPress: () => void; title: string; detail: string }) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={onPress} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
      <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: colors.ink, backgroundColor: on ? colors.ink : colors.paper, marginTop: 1 }} />
      <View style={{ flex: 1 }}>
        <T style={{ ...font('body', 700), fontSize: 15 }}>{title}</T>
        <T style={{ fontSize: 13, color: colors.muted }}>{detail}</T>
      </View>
    </Pressable>
  );
}

/* ---------------- Toast ---------------- */
export function Toast() {
  const { toast } = useStore();
  const insets = useSafeAreaInsets();
  if (!toast) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 96 + insets.bottom, alignItems: 'center', zIndex: 100 }}>
      <View accessibilityLiveRegion="polite" accessibilityRole="alert" style={styles.toast}>
        <T style={{ ...font('body', 600), fontSize: 14, lineHeight: 20, color: colors.paper }}>{toast}</T>
      </View>
    </View>
  );
}

export const linkText = (children: ReactNode, onPress: () => void, style?: StyleProp<TextStyle>) => (
  <T accessibilityRole="link" onPress={onPress} style={[type.link, style]}>{children}</T>
);
export { inline };

export const styles = StyleSheet.create({
  content: { paddingTop: 16, paddingRight: layout.gutterRight, paddingBottom: 20, paddingLeft: layout.gutter },
  brandbar: { height: layout.header, flexShrink: 0, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 2, borderColor: colors.ink, backgroundColor: colors.white },
  iconCircle: { borderRadius: radii.pill, borderWidth: 2, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  notifDot: { position: 'absolute', top: -5, right: -5, minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: radii.pill, backgroundColor: colors.coral, borderWidth: 2, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  titlebar: { flexShrink: 0, paddingTop: 8, paddingRight: 20, paddingBottom: 14, paddingLeft: 16, borderBottomWidth: 2, borderColor: colors.ink, gap: 2, backgroundColor: colors.white },
  plain: { borderBottomWidth: 0, paddingTop: 12, paddingHorizontal: 16, paddingBottom: 0, gap: 4 },
  inline: { height: layout.header, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 0, paddingHorizontal: 16 },
  back: { width: 44, height: 44, marginLeft: -12, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  tabbar: { flexShrink: 0, borderTopWidth: 2, borderColor: colors.ink, backgroundColor: colors.paper, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4 },
  // Five equal slots, so the middle tab is centered whatever the labels' lengths.
  tabSlot: { flex: 1, height: 60, alignItems: 'center', justifyContent: 'center' },
  ballTab: { flex: 1, height: 60, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 6 },
  tabBall: { position: 'absolute', top: -9, width: 48, height: 48, borderRadius: radii.pill, borderWidth: 2, borderColor: colors.ink, backgroundColor: colors.paper, alignItems: 'center', justifyContent: 'center', ...shadow(2) },
  tab: { height: 40, paddingHorizontal: 6, flexDirection: 'row', alignItems: 'center', borderRadius: radii.pill, borderWidth: 2, borderColor: 'transparent' },
  tabActive: { paddingHorizontal: 9, backgroundColor: colors.purple, borderColor: colors.ink },
  dot: { position: 'absolute', top: 4, right: 2, width: 10, height: 10, borderRadius: radii.pill, backgroundColor: colors.coral, borderWidth: 2, borderColor: colors.ink },
  footbar: { flexShrink: 0, paddingTop: 14, paddingRight: 20, paddingLeft: 16, borderTopWidth: 2, borderColor: colors.ink, backgroundColor: colors.paper, flexDirection: 'row', gap: 10 },
  composer: { flexShrink: 0, paddingVertical: 10, paddingHorizontal: 16, flexDirection: 'row', gap: 8, borderTopWidth: 2, borderColor: colors.ink, backgroundColor: colors.paper },
  field: { flex: 1, minWidth: 0, height: 48, paddingHorizontal: 16, borderWidth: 2, borderColor: colors.ink, borderRadius: radii.pill, backgroundColor: colors.white, fontSize: 15, color: colors.ink, ...font('body', 400) },
  send: { flexShrink: 0, borderRadius: radii.pill, borderWidth: 2, borderColor: colors.ink, backgroundColor: colors.purple, alignItems: 'center', justifyContent: 'center' },
  search: { width: '100%', height: 48, paddingLeft: 42, paddingRight: 16, borderWidth: 2, borderColor: colors.ink, borderRadius: radii.pill, backgroundColor: colors.paper, fontSize: 15, color: colors.ink, ...font('body', 400) },
  input: { width: '100%', height: 48, paddingHorizontal: 14, borderWidth: 2, borderColor: colors.ink, borderRadius: 12, backgroundColor: colors.paper, fontSize: 15, color: colors.ink, ...font('body', 400) },
  textarea: { width: '100%', paddingVertical: 10, paddingHorizontal: 14, borderWidth: 2, borderColor: colors.ink, borderRadius: 12, backgroundColor: colors.paper, fontSize: 15, lineHeight: 22, color: colors.ink, ...font('body', 400) },
  hand: { ...font('hand', 700), fontSize: 23, lineHeight: 26 },
  togglePill: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 40, paddingLeft: 4, paddingRight: 14, borderWidth: 2, borderColor: colors.ink, borderRadius: radii.pill, backgroundColor: colors.paper },
  listbox: { position: 'absolute', right: 0, top: 52, padding: 6, width: 184, backgroundColor: colors.paper, borderWidth: 2, borderColor: colors.ink, borderRadius: 14, gap: 4, zIndex: 5, ...shadow(4) },
  listItem: { width: '100%', height: 40, paddingHorizontal: 12, borderWidth: 2, borderColor: 'transparent', borderRadius: 10, justifyContent: 'center' },
  listItemOn: { backgroundColor: colors.purple, borderColor: colors.ink },
  toast: { maxWidth: 380, marginHorizontal: '5%', backgroundColor: colors.ink, borderWidth: 2, borderColor: colors.ink, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 14, ...shadow(3, colors.purple) },
});
