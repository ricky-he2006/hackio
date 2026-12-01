/** Taste pieces from docs/mocks/TasteConnect.dc.html and Taste.dc.html: the companion's speech bubble, the source rows
 *  (Letterboxd, Pinterest, Share to <companion>), and the sheets behind Connect. */
import Constants from 'expo-constants';
import { useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { CompanionFigure, artFor, type Species } from './Companion';
import { Input, Labeled } from './chrome';
import { Btn, T } from './ui';
import { companionName, connectLetterboxd, connectPinterest, importLetterboxdCsv, shareToCompanion, type TasteView } from '@/lib/taste';
import { store, useStore } from '@/store';
import { colors, font, type } from '@/theme';

const INK = colors.ink;
export const shareExtensionOn = !!Constants.expoConfig?.extra?.shareExtension;

/** The companion with a speech bubble (tail at bottom left). */
export function CompanionSays({ children, size = 64 }: { children: ReactNode; size?: number }) {
  const { S } = useStore();
  const c = S?.me.companion;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
      {c ? <CompanionFigure species={c.species as Species} color={c.color} accent={c.accent} accessory={artFor(c, S?.catalog).accessory} size={size} /> : null}
      <View style={{ flex: 1, borderWidth: 2, borderColor: INK, borderTopLeftRadius: 14, borderTopRightRadius: 14, borderBottomRightRadius: 14, borderBottomLeftRadius: 4, backgroundColor: colors.lav1, paddingVertical: size > 56 ? 10 : 8, paddingHorizontal: 12 }}>
        <T style={{ fontSize: 14, lineHeight: 19 }}>{children}</T>
      </View>
    </View>
  );
}

const icon = {
  letterboxd: <Svg width={18} height={18} viewBox="0 0 24 24" fill="none"><Rect x={3} y={4} width={18} height={16} rx={2} stroke={INK} strokeWidth={2.2} /><Path d="M10 9l5 3-5 3z" stroke={INK} strokeWidth={2.2} /></Svg>,
  pinterest: <Svg width={18} height={18} viewBox="0 0 24 24" fill="none"><Path d="M12 21v-8" stroke={INK} strokeWidth={2.2} /><Circle cx={12} cy={9} r={6} stroke={INK} strokeWidth={2.2} /></Svg>,
  share: <Svg width={18} height={18} viewBox="0 0 24 24" fill="none"><Path d="M12 3v12" stroke={INK} strokeWidth={2.2} /><Path d="M7 8l5-5 5 5" stroke={INK} strokeWidth={2.2} /><Path d="M5 13v6a2 2 0 002 2h10a2 2 0 002-2v-6" stroke={INK} strokeWidth={2.2} /></Svg>,
};
const check = <Svg width={14} height={14} viewBox="0 0 24 24" fill="none"><Path d="M5 12l5 5 9-10" stroke={INK} strokeWidth={3} /></Svg>;

function SourceRow({ tint, glyph, title, sub, connected, action, onPress, label }: { tint: string; glyph: ReactNode; title: string; sub: string; connected: boolean; action: string; onPress: () => void; label: string }) {
  return (
    <View style={{ borderWidth: 2, borderColor: INK, borderRadius: 14, backgroundColor: colors.paper, boxShadow: `4px 4px 0px ${INK}`, paddingVertical: 10, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ width: 34, height: 34, flexShrink: 0, borderWidth: 2, borderColor: INK, borderRadius: 10, backgroundColor: tint, alignItems: 'center', justifyContent: 'center' }}>{glyph}</View>
      <View style={{ flex: 1 }}>
        <T style={{ ...font('body', 700), fontSize: 16, lineHeight: 21 }}>{title}</T>
        <T style={{ fontSize: 13, lineHeight: 17, color: colors.muted }}>{sub}</T>
      </View>
      {connected ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`${title}: connected. Manage`} onPress={onPress} style={{ height: 34, paddingHorizontal: 12, borderRadius: 99, backgroundColor: colors.green, borderWidth: 2, borderColor: INK, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          {check}<T style={{ ...font('body', 700), fontSize: 13 }}>Connected</T>
        </Pressable>
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={{ height: 34, paddingHorizontal: 12, borderRadius: 99, backgroundColor: colors.white, borderWidth: 2, borderColor: INK, alignItems: 'center', justifyContent: 'center' }}>
          <T style={{ ...font('body', 700), fontSize: 14 }}>{action}</T>
        </Pressable>
      )}
    </View>
  );
}

/** The three source rows. `view` is the current taste status (null while loading). */
export function SourceRows({ view, onChange }: { view: TasteView | null; onChange: () => void }) {
  const [sheet, setSheet] = useState<'letterboxd' | 'share' | null>(null);
  const on = (s: string) => !!view?.sources.some(x => x.source === s);
  const name = companionName();
  const pinterest = async () => {
    try { if (await connectPinterest()) onChange(); } catch (e: any) { store.showToast(e.message); }
  };
  return (
    <View style={{ gap: 10 }}>
      <SourceRow tint={colors.yellow} glyph={icon.letterboxd} title="Letterboxd" sub="Films you've logged and rated" connected={on('letterboxd')} action="Connect" label="Connect Letterboxd" onPress={() => setSheet('letterboxd')} />
      <SourceRow tint={colors.coral} glyph={icon.pinterest} title="Pinterest" sub="Your boards: style, food, places" connected={on('pinterest')} action="Connect" label="Connect Pinterest" onPress={pinterest} />
      <SourceRow tint={colors.purple} glyph={icon.share} title={`Share to ${name}`} sub="Send any post, video or link from other apps" connected={on('share')} action="Turn on" label={`Turn on Share to ${name}`} onPress={() => setSheet('share')} />
      <LetterboxdSheet visible={sheet === 'letterboxd'} username={view?.sources.find(s => s.source === 'letterboxd')?.username ?? null} onClose={() => setSheet(null)} onDone={() => { setSheet(null); onChange(); }} />
      <ShareSheet visible={sheet === 'share'} onClose={() => setSheet(null)} onDone={() => { setSheet(null); onChange(); }} />
    </View>
  );
}

function Sheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title: string; children: ReactNode }) {
  return (
    <Modal transparent animationType="slide" visible={visible} onRequestClose={onClose}>
      {/* Sheets hold text fields, so they rise with the keyboard. */}
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <Pressable accessibilityLabel="Close" onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(29,26,47,0.35)' }} />
        <View style={{ backgroundColor: colors.paper, borderTopLeftRadius: 24, borderTopRightRadius: 24, borderWidth: 2, borderBottomWidth: 0, borderColor: INK, padding: 16, paddingBottom: 34, gap: 12 }}>
          <View style={{ alignSelf: 'center', width: 44, height: 5, borderRadius: 99, backgroundColor: INK, opacity: 0.8 }} />
          <T accessibilityRole="header" style={type.h21}>{title}</T>
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function LetterboxdSheet({ visible, username, onClose, onDone }: { visible: boolean; username: string | null; onClose: () => void; onDone: () => void }) {
  const [value, setValue] = useState(username || '');
  const [busy, setBusy] = useState(false);
  const run = (fn: () => Promise<unknown>) => async () => { setBusy(true); try { if ((await fn()) !== false) onDone(); } catch (e: any) { store.showToast(e.message); } finally { setBusy(false); } };
  return (
    <Sheet visible={visible} onClose={onClose} title="Letterboxd">
      <T style={[type.body14, { color: colors.muted }]}>{companionName()} reads your public diary feed every 12 hours. Your profile needs to be public.</T>
      <Labeled label="Letterboxd username">
        <Input value={value} onChangeText={setValue} placeholder="yourname" autoCapitalize="none" autoCorrect={false} returnKeyType="done" onSubmitEditing={run(() => connectLetterboxd(value))} />
      </Labeled>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Btn flex variant="primary" size="h48" disabled={busy || !value.trim()} onPress={run(() => connectLetterboxd(value))}>{username ? 'Update' : 'Connect'}</Btn>
        <Btn flex size="h48" disabled={busy} onPress={run(importLetterboxdCsv)}>Import history</Btn>
      </View>
      <T style={type.meta}>Import history: in Letterboxd, go to Settings, then Import & Export, export your data, and pick ratings.csv or diary.csv from the zip.</T>
      {username ? <Btn size="h48" disabled={busy} onPress={run(async () => { await store.api('/taste/disconnect', { source: 'letterboxd' }); store.showToast('Letterboxd disconnected.'); })}>Disconnect</Btn> : null}
    </Sheet>
  );
}

function ShareSheet({ visible, onClose, onDone }: { visible: boolean; onClose: () => void; onDone: () => void }) {
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const name = companionName();
  const save = async () => { setBusy(true); try { await shareToCompanion({ url: /^https?:/i.test(url.trim()) ? url.trim() : null, text: /^https?:/i.test(url.trim()) ? null : url }); setUrl(''); onDone(); } catch (e: any) { store.showToast(e.message); } finally { setBusy(false); } };
  return (
    <Sheet visible={visible} onClose={onClose} title={`Share to ${name}`}>
      <T style={type.body14}>{shareExtensionOn
        ? `In any app, tap Share, then Disco. ${name} keeps the post's title and link, nothing else.`
        : `The share sheet button needs this build to be signed with an Apple Developer team. Until then, paste a link or a few words here.`}</T>
      <Labeled label="Link or note">
        <Input value={url} onChangeText={setUrl} placeholder="https://… or “that jazz bar video”" autoCapitalize="none" autoCorrect={false} returnKeyType="done" onSubmitEditing={save} />
      </Labeled>
      <Btn variant="primary" size="lg" disabled={busy || !url.trim()} onPress={save}>Send to {name}</Btn>
      <T style={type.meta}>YouTube links are fine to share. {name} never opens the link; it keeps only what you send.</T>
    </Sheet>
  );
}
