/** Screen 16 · Quick rate: "Been here?" deck. */
import { useEffect } from 'react';
import { View } from 'react-native';
import { PlacePhoto, PlaceTag, useColor } from '@/components/blocks';
import { Content, Screen } from '@/components/chrome';
import { BookmarkIcon } from '@/components/icons';
import { AvStack, Btn, Card, Row, T } from '@/components/ui';
import { meta, price } from '@/lib/format';
import { router } from 'expo-router';
import { useStore, store, useAction } from '@/store';
import { colors, font, type } from '@/theme';
import { Progress } from './welcome';

async function finishQuick() {
  const answers = store.ui.quick?.answers || [];
  store.ui.quick = null;
  await store.api('/onboard', { answers });
  await store.refresh();
  if (router.canDismiss()) router.dismissAll();
  router.replace('/chat');
  router.push('/addfriends?onboarding=1');
  const rated = answers.filter(a => ['loved', 'fine', 'not'].includes(a.answer)).length;
  if (rated) store.showToast(`${rated} rough rating${rated > 1 ? 's' : ''} saved. Fine-tune them anytime.`);
}

export default function QuickRateScreen() {
  useStore();
  const act = useAction();
  const color = useColor();
  useEffect(() => {
    if (!store.ui.quick) store.api('/quickrate').then(picks => { store.ui.quick = { i: 0, answers: [], picks }; store.bump(); }).catch(e => store.showToast(e.message));
  }, []);
  const q = store.ui.quick;
  const pick = q?.picks[q.i];
  if (!q || !pick) return <Screen><Content gap={20} contentStyle={{ paddingTop: 40 }}><T style={type.meta}>{q ? 'Saving your picks…' : 'Finding popular spots…'}</T></Content></Screen>;
  const p = pick.place;
  const answer = act(async (value: string) => { q.answers.push({ placeId: p.id, answer: value }); q.i++; if (q.i >= q.picks.length) await finishQuick(); else store.bump(); });
  return (
    <Screen>
      <Content gap={20} contentStyle={{ paddingTop: 40, paddingBottom: 24, flexGrow: 1 }}>
        <Progress on={2} />
        <Row between style={{ alignItems: 'flex-end' }}>
          <T accessibilityRole="header" style={[type.title, type.t30]}>Been here?</T>
          <T style={[type.h18, font('display', 800, 18)]}>{q.i + 1}<T style={{ color: colors.muted }}> / {q.picks.length}</T></T>
        </Row>
        <View style={{ position: 'relative', height: 380, flexShrink: 0 }}>
          <View accessibilityElementsHidden style={{ position: 'absolute', top: 14, right: -6, bottom: -10, left: 10, transform: [{ rotate: '3deg' }], backgroundColor: colors.paper, borderWidth: 2, borderColor: colors.ink, borderRadius: 18 }} />
          <Card radius={18} sh={5} gap={10} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, padding: 14 }}>
            <PlacePhoto p={p} action={false} style={{ height: 200, borderRadius: 12 }} />
            <Row gap={8}><T style={type.h24}>{p.name}</T><PlaceTag p={p} /></Row>
            <T style={type.meta}>{meta([p.area, price(p)])}</T>
            <Row gap={8}>
              {pick.reviewers.length ? <AvStack users={pick.reviewers} size={22} overlap={-6} colorFor={color} /> : null}
              <T style={[type.meta, font('body', 600), { color: colors.ink }]}>{pick.reviewers.length ? 'Popular with people you know' : 'Popular in Columbus'}</T>
            </Row>
          </Card>
        </View>
        <View style={{ gap: 10 }}>
          <Row gap={8}>{([['loved', 'Loved it'], ['fine', 'It was fine'], ['not', 'Not for me']] as const).map(([v, l], i) => <Btn key={v} flex size="lg" variant={i === 0 ? 'primary' : 'default'} textStyle={{ fontSize: 15 }} onPress={() => answer(v)}>{l}</Btn>)}</Row>
          <Row gap={8}>
            <Btn flex variant="dashed" smText onPress={() => answer('never')}>Never been</Btn>
            <Btn flex variant="dashed" smText onPress={() => answer('want')}><BookmarkIcon on={false} />Want to try</Btn>
          </Row>
        </View>
        <T style={[type.meta, { textAlign: 'center', marginTop: 'auto' }]}>Quick picks become rough ratings you can fine-tune later. Friends see your ratings and Want to try list. <T accessibilityRole="link" style={[type.link, { fontSize: 13 }]} onPress={act(finishQuick)}>Skip to friends</T></T>
      </Content>
    </Screen>
  );
}
