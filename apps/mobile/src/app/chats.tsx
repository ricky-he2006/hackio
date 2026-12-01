/** Every chat: main (recommendations) plus one per adventure. */
import { View } from 'react-native';
import { Content, Screen, Titlebar } from '@/components/chrome';
import { ChevronIcon } from '@/components/icons';
import { Card, Sticker, T } from '@/components/ui';
import { dparts, STATUS_TILT, status, t12 } from '@/lib/format';
import { goThread, tab } from '@/nav';
import { useStore } from '@/store';
import { font, type } from '@/theme';

const Preview = ({ text }: { text?: string }) => (text ? <T style={type.meta12} numberOfLines={1}>{text}</T> : null);

export default function ChatsScreen() {
  const { S } = useStore();
  if (!S) return null;
  const threads = (S.threads || []).map(t => ({ t, p: S.plans.find(p => p.id === t.id) })).filter(x => x.p);
  return (
    <Screen>
      <Titlebar title="Chats" size="t30" />
      <Content gap={8}>
        <View style={{ gap: 18, paddingTop: 6 }}>
          <Card pad="rowPad" row gap={12} onPress={() => tab('chat')}>
            <View style={{ flex: 1, minWidth: 0 }}><T style={[type.body15, font('body', 700)]}>Main chat</T><T style={type.meta12}>Recommendations and questions</T><Preview text={S.chat.at(-1)?.text} /></View>
            <ChevronIcon />
          </Card>
          {threads.length ? <T accessibilityRole="header" style={[type.eyebrow, { marginTop: 10 }]}>Adventures</T> : null}
          {threads.map(({ t, p }) => {
            const st = status(p!);
            return (
              <Card key={t.id} pad="rowPad" row gap={12} onPress={() => goThread(t.id)}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T style={[type.body15, font('body', 700)]}>{t.title}</T>
                  <T style={type.meta12}>{[dparts(t.date).long, t12(t.time), t.place].filter(Boolean).join(' · ')}</T>
                  <Preview text={t.messages.at(-1)?.text} />
                </View>
                <ChevronIcon />
                <Sticker text={st.label} tone={st.tone} tilt={STATUS_TILT[st.key] ?? 3} />
              </Card>
            );
          })}
          {threads.length ? null : <T style={type.meta}>No adventures yet. Start one from Adventures, or ask your agent to plan something with friends.</T>}
        </View>
      </Content>
    </Screen>
  );
}
