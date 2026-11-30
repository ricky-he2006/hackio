/** Screen 15 · Welcome: "First, show us your taste." (Replaced by the TasteConnect mock in Phase 4.) */
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { Ball, Content, Screen } from '@/components/chrome';
import { CheckIcon, MusicIcon, PinIcon, PlayIcon } from '@/components/icons';
import { Btn, Card, DividerOr, Row, Sticker, T } from '@/components/ui';
import { go } from '@/nav';
import { useStore, useAction, store } from '@/store';
import { colors, font, shadow, type } from '@/theme';

const IMPORTS: [string, string, string, string, ReactNode][] = [
  ['music', 'Music you listen to', 'Connect your music app', '#B79CFF', <MusicIcon key="m" />],
  ['places', 'Places you’ve saved', 'Import saved spots from your maps app', '#FF6F59', <PinIcon key="p" />],
  ['shows', 'Movies and shows', 'Connect your streaming app', '#FFD666', <PlayIcon key="s" />],
];

export function Progress({ on, total = 3 }: { on: number; total?: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 6, flexShrink: 0 }} accessibilityElementsHidden>
      {Array.from({ length: total }, (_, i) => <View key={i} style={[{ flex: 1, height: 6, borderRadius: 999 }, i < on ? { backgroundColor: colors.ink } : { borderWidth: 1.5, borderColor: colors.ink }]} />)}
    </View>
  );
}

export default function WelcomeScreen() {
  useStore();
  const act = useAction();
  return (
    <Screen>
      <Content gap={22} contentStyle={{ paddingTop: 40, paddingBottom: 24, flexGrow: 1 }}>
        <Progress on={1} />
        <View>
          <Row gap={12}>
            <Ball size={66} />
            <View>
              <T style={[type.wordmark, { ...font('display', 800, 44), fontSize: 44, lineHeight: 46 }]}>Disco</T>
              <T style={[type.eyebrow, { color: colors.muted, letterSpacing: 0.96, marginTop: 6 }]}>Stress less, party more</T>
            </View>
          </Row>
          <T accessibilityRole="header" style={[type.title, type.t30, { marginTop: 14 }]}>First, show us your taste.</T>
          <T style={[type.body15, { color: colors.muted, marginTop: 8 }]}>Bring in what you already love so your friends’ picks make sense on day one. Takes about a minute.</T>
        </View>
        <View accessibilityLabel="Import" style={{ gap: 10 }}>
          {IMPORTS.map(([key, title, sub, color, icon]) => {
            const on = !!store.ui.imports[key];
            return (
              <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => { store.ui.imports[key] = !on; store.bump(); }}
                style={[{ height: 60, paddingHorizontal: 14, borderRadius: 14, borderWidth: 2, borderColor: colors.ink, backgroundColor: colors.paper, flexDirection: 'row', alignItems: 'center', gap: 12 }, on ? { backgroundColor: colors.lav1 } : shadow(3)]}>
                <View style={{ width: 34, height: 34, borderRadius: 10, borderWidth: 2, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center', backgroundColor: color }}>{icon}</View>
                <View style={{ flex: 1 }}>
                  <T style={[type.body15, font('body', 700)]}>{title}</T>
                  {on ? <T style={[type.meta12, font('body', 700), { color: colors.greenInk }]}>Demo connection · nothing imported</T> : <T style={type.meta12}>{sub}</T>}
                </View>
                {on ? <CheckIcon /> : <T style={{ ...font('body', 700), fontSize: 13 }}>Connect</T>}
              </Pressable>
            );
          })}
        </View>
        <DividerOr />
        <Card onPress={() => go('/quickrate')} gap={2} style={{ paddingVertical: 14, paddingHorizontal: 16 }}>
          <Sticker text="1 min" tone="yellow" tilt={4} style={{ paddingHorizontal: 9 }} />
          <T style={type.h18}>Rate 10 Columbus spots</T>
          <T style={type.meta}>Quick taps: loved it, fine, or never been</T>
        </Card>
        <View style={{ gap: 10, marginTop: 'auto' }}>
          <Btn variant="primary" size="lg" onPress={() => go('/quickrate')}>Continue</Btn>
          <T style={[type.meta, { textAlign: 'center' }]}>Next: find your friends · <T accessibilityRole="link" style={[type.link, { fontSize: 13 }]} onPress={act(async () => { await store.api('/onboard', { answers: [] }); await store.refresh(); })}>Skip for now</T></T>
        </View>
      </Content>
    </Screen>
  );
}
