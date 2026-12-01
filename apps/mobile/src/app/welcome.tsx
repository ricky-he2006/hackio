/** Onboarding step 2: "First, show us your taste." (docs/mocks/TasteConnect.dc.html). Letterboxd, Pinterest, and
 *  Share to <companion> are real connections; "Rate 10 Columbus spots" stays as the fallback. */
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Content, Screen } from '@/components/chrome';
import { CompanionSays, SourceRows } from '@/components/taste';
import { T } from '@/components/ui';
import { companionName, loadTaste, type TasteView } from '@/lib/taste';
import { go } from '@/nav';
import { useStore, useAction, store } from '@/store';
import { colors, font } from '@/theme';

/** Onboarding progress dashes (Main / TasteConnect mocks): 5px tall, filled or 2px outlined. */
export function Progress({ on, total = 4 }: { on: number; total?: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 6, flexShrink: 0 }} accessibilityElementsHidden>
      {Array.from({ length: total }, (_, i) => <View key={i} style={[{ flex: 1, height: 5, borderRadius: 99 }, i < on ? { backgroundColor: colors.ink } : { borderWidth: 2, borderColor: colors.ink }]} />)}
    </View>
  );
}

export default function WelcomeScreen() {
  useStore();
  const act = useAction();
  const [view, setView] = useState<TasteView | null>(null);
  const refresh = useCallback(() => { loadTaste().then(setView).catch(() => {}); }, []);
  useEffect(refresh, [refresh]);
  const name = companionName();
  const finish = act(async () => {
    await store.api('/taste/start', {});
    await store.api('/onboard', { answers: [] });
    await store.refresh();
    router.replace('/chat');
    router.push('/addfriends?onboarding=1');
  });
  return (
    <Screen bg={colors.white}>
      <Content gap={12} contentStyle={{ paddingTop: 36, paddingHorizontal: 16, paddingBottom: 18, flexGrow: 1 }}>
        <Progress on={2} />
        <CompanionSays size={64}>Show me what you’re into and I’ll find stuff your friends vouch for. <T style={font('body', 700)}>— {name}</T></CompanionSays>
        <T accessibilityRole="header" style={{ ...font('display', 800, 32), fontSize: 32, lineHeight: 34, letterSpacing: -0.64 }}>First, show us your taste.</T>
        <T style={{ fontSize: 15, lineHeight: 21, color: colors.muted }}>Connect what you already use. {name} checks back every couple of weeks, so your taste stays current.</T>
        <SourceRows view={view} onChange={refresh} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }} accessibilityElementsHidden>
          <View style={{ flex: 1, borderTopWidth: 2, borderStyle: 'dashed', borderColor: '#C8C4BC' }} />
          <T style={{ fontSize: 14, color: colors.muted }}>or</T>
          <View style={{ flex: 1, borderTopWidth: 2, borderStyle: 'dashed', borderColor: '#C8C4BC' }} />
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Rate 10 Columbus spots, about 1 minute" onPress={() => go('/quickrate')}
          style={{ position: 'relative', borderWidth: 2, borderColor: colors.ink, borderRadius: 14, backgroundColor: colors.paper, paddingVertical: 12, paddingHorizontal: 14, gap: 2 }}>
          <View style={{ position: 'absolute', top: -12, right: 14, transform: [{ rotate: '4deg' }], backgroundColor: colors.yellow, borderWidth: 2, borderColor: colors.ink, borderRadius: 99, paddingVertical: 1, paddingHorizontal: 10 }}>
            <T style={{ ...font('body', 800), fontSize: 12, lineHeight: 16 }}>1 MIN</T>
          </View>
          <T style={{ ...font('display', 700, 18), fontSize: 18, lineHeight: 23 }}>Rate 10 Columbus spots</T>
          <T style={{ fontSize: 14, lineHeight: 19, color: colors.muted }}>Quick taps: loved it, fine, or never been</T>
        </Pressable>
        <View style={{ flex: 1, minHeight: 8 }} />
        <Pressable accessibilityRole="button" onPress={finish}
          style={({ pressed }) => [{ height: 54, borderWidth: 2, borderColor: colors.ink, borderRadius: 14, backgroundColor: colors.purple, boxShadow: `4px 4px 0px ${colors.ink}`, alignItems: 'center', justifyContent: 'center' },
            pressed && { transform: [{ translateX: 2 }, { translateY: 2 }], boxShadow: `2px 2px 0px ${colors.ink}` }]}>
          <T style={{ ...font('body', 700), fontSize: 18 }}>Continue</T>
        </Pressable>
        <T style={{ textAlign: 'center', fontSize: 14, lineHeight: 18, color: colors.muted }}>
          Next: find your friends · <T accessibilityRole="link" style={{ ...font('body', 700), fontSize: 14, color: colors.ink, textDecorationLine: 'underline' }} onPress={act(async () => { await store.api('/onboard', { answers: [] }); await store.refresh(); })}>Skip for now</T>
        </T>
      </Content>
    </Screen>
  );
}
