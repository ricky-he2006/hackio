/** You › Taste: what the companion has picked up (docs/mocks/Taste.dc.html). Only its owner can see it. Also the target
 *  of disco://taste (the Pinterest sign-in comes back here). */
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Alert, Platform, Pressable, View } from 'react-native';
import { BackIcon, ChevronIcon } from '@/components/icons';
import { CompanionSays, SourceRows } from '@/components/taste';
import { Card, T } from '@/components/ui';
import { Content, Screen } from '@/components/chrome';
import { companionName, exportTaste, loadTaste, shortDate, type TasteView } from '@/lib/taste';
import { back, go } from '@/nav';
import { store, useAction } from '@/store';
import { colors, font } from '@/theme';

const h2 = { ...font('body', 800), fontSize: 13, lineHeight: 17, letterSpacing: 0.78, textTransform: 'uppercase' as const };
const sectionBox = (bg: string) => ({ borderWidth: 2, borderColor: colors.ink, borderRadius: 14, backgroundColor: bg, paddingVertical: 10, paddingHorizontal: 12, gap: 6 });
const Section = ({ title, bg = colors.paper, children, gap = 6 }: { title: string; bg?: string; children: ReactNode; gap?: number }) => (
  <View accessibilityRole="summary" style={[sectionBox(bg), { gap }]}><T accessibilityRole="header" style={h2}>{title}</T>{children}</View>
);
const CHIP: Record<string, string> = { letterboxd: colors.yellow, pinterest: '#FF8A7A', share: colors.lav2, takes: colors.paper, checkins: colors.white };
const LABEL: Record<string, string> = { letterboxd: 'Letterboxd', pinterest: 'Pinterest', share: 'Shares', takes: 'Your takes', checkins: 'Check-ins' };

export default function TasteScreen() {
  const act = useAction();
  const params = useLocalSearchParams<{ pinterest?: string }>();
  const [view, setView] = useState<TasteView | null>(null);
  const refresh = useCallback(() => { loadTaste().then(setView).catch(e => store.showToast(e.message)); }, []);
  useFocusEffect(refresh);
  const name = companionName(), doc = view?.doc;
  // Back from the Pinterest sign-in (disco://taste?pinterest=…).
  useEffect(() => { if (params.pinterest === 'connected') store.showToast('Pinterest connected.'); else if (params.pinterest === 'error') store.showToast('Pinterest didn’t connect. Try again.'); }, [params.pinterest]);

  const confirmDelete = () => {
    const run = act(async () => { await store.api('/taste/delete', {}); store.showToast('Taste data deleted.'); refresh(); });
    const msg = `This deletes ${name}'s notes about you, every earlier version, and everything imported, and disconnects your sources. ${name} starts fresh.`;
    if (Platform.OS === 'web') { if (globalThis.confirm?.(msg)) run(); return; }
    Alert.alert('Delete taste data?', msg, [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: run }]);
  };
  const learning = [...(view?.sources || []).map(s => s.source).filter(s => s !== 'lastfm'), ...(view?.takes ? ['takes'] : []), ...(view?.checkins ? ['checkins'] : [])];

  return (
    <Screen bg={colors.white}>
      <View style={{ height: 64, flexShrink: 0, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: 2, borderColor: colors.ink }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={back} style={{ width: 44, height: 44, borderRadius: 99, borderWidth: 2, borderColor: colors.ink, backgroundColor: colors.paper, alignItems: 'center', justifyContent: 'center' }}><BackIcon /></Pressable>
        <T accessibilityRole="header" style={{ flex: 1, ...font('display', 800, 22), fontSize: 22, lineHeight: 26 }}>Your taste</T>
        {doc ? (
          <Pressable accessibilityRole="button" onPress={() => go('/taste-edit')} style={{ height: 38, paddingHorizontal: 14, borderWidth: 2, borderColor: colors.ink, borderRadius: 99, backgroundColor: colors.purple, justifyContent: 'center' }}>
            <T style={{ ...font('body', 700), fontSize: 14 }}>Edit</T>
          </Pressable>
        ) : null}
      </View>
      <Content gap={12} contentStyle={{ paddingVertical: 14, paddingHorizontal: 16, flexGrow: 1 }}>
        {!view ? <T style={{ color: colors.muted }}>Loading…</T> : !doc ? (
          <>
            <CompanionSays size={52}>I haven’t written anything about you yet. Connect something, share a few posts, or rate some spots, and I’ll start.</CompanionSays>
            <SourceRows view={view} onChange={refresh} />
          </>
        ) : (
          <>
            <CompanionSays size={52}>Here’s what I’ve picked up. Fix anything I got wrong. Only you can see this.</CompanionSays>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <T style={{ fontSize: 12, color: colors.muted }}>Updated {shortDate(view.updatedAt)}</T>
              {view.nextRefreshAt ? <T style={{ fontSize: 12, color: colors.muted }}>Next refresh {shortDate(view.nextRefreshAt)}</T> : null}
            </View>
            <Section title="Core taste" gap={8}>
              {doc.core.length ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {doc.core.map(c => <View key={c} style={{ borderWidth: 2, borderColor: colors.ink, borderRadius: 99, backgroundColor: colors.lav2, paddingVertical: 3, paddingHorizontal: 10 }}><T style={{ ...font('body', 600), fontSize: 13, lineHeight: 17 }}>{c}</T></View>)}
                </View>
              ) : <T style={{ fontSize: 14, color: colors.muted }}>Nothing lasting yet.</T>}
            </Section>
            {doc.phases.length ? (
              <Section title="Current phases" bg={colors.cream}>
                {doc.phases.map(p => (
                  <View key={p.label} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                    <T style={{ fontSize: 14, lineHeight: 19, flex: 1 }}><T style={font('body', 700)}>{p.label}</T>{p.note ? ` · ${p.note}` : ''}</T>
                    <T style={{ fontSize: 14, lineHeight: 19, color: '#4A4558' }}>since {new Date(`${p.since}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })}</T>
                  </View>
                ))}
              </Section>
            ) : null}
            {doc.dislikes.length ? <Section title="Not into"><T style={{ fontSize: 14, lineHeight: 19 }}>{doc.dislikes.join(' · ')}</T></Section> : null}
            {doc.social.length ? <Section title="Going out"><T style={{ fontSize: 14, lineHeight: 19 }}>{doc.social.join(' · ')}</T></Section> : null}
            {doc.personality.length ? <Section title={`How ${name} talks to you`}><T style={{ fontSize: 14, lineHeight: 19 }}>{doc.personality.join(' ')}</T></Section> : null}
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <T style={{ ...font('body', 700), fontSize: 13 }}>Learning from:</T>
              {learning.length ? learning.map(s => <View key={s} style={{ borderWidth: 2, borderColor: colors.ink, borderRadius: 99, paddingVertical: 2, paddingHorizontal: 8, backgroundColor: CHIP[s] }}><T style={{ fontSize: 13, lineHeight: 17 }}>{LABEL[s]}</T></View>) : <T style={{ fontSize: 13, color: colors.muted }}>nothing yet</T>}
            </View>
            <Card row gap={10} onPress={() => go('/taste-sources')} accessibilityLabel="Connections: Letterboxd, Pinterest and more" style={{ paddingVertical: 10, paddingHorizontal: 12 }}>
              <View style={{ flex: 1 }}>
                <T style={{ ...font('body', 700), fontSize: 15, lineHeight: 20 }}>Connections</T>
                <T style={{ fontSize: 13, lineHeight: 17, color: colors.muted }}>Letterboxd, Pinterest and more</T>
              </View>
              <ChevronIcon />
            </Card>
            {view.sources.filter(s => s.error).map(s => <T key={s.source} style={{ fontSize: 13, color: colors.redInk }}>{LABEL[s.source]}: {s.error}</T>)}
          </>
        )}
        <View style={{ flex: 1 }} />
        {doc ? (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable accessibilityRole="button" onPress={act(exportTaste)} style={{ flex: 1, height: 46, borderWidth: 2, borderColor: colors.ink, borderRadius: 12, backgroundColor: colors.paper, alignItems: 'center', justifyContent: 'center' }}>
              <T style={{ ...font('body', 700), fontSize: 15 }}>Export</T>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={confirmDelete} style={{ flex: 1, height: 46, borderWidth: 2, borderColor: colors.ink, borderRadius: 12, backgroundColor: '#FFE0D6', alignItems: 'center', justifyContent: 'center' }}>
              <T style={{ ...font('body', 700), fontSize: 15 }}>Delete taste data</T>
            </Pressable>
          </View>
        ) : null}
      </Content>
    </Screen>
  );
}
