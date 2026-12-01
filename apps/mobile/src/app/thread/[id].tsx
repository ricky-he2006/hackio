/** An adventure's own chat: its plan updates, invitations, and anything said about it. */
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, type ComponentRef } from 'react';
import { ScrollView, View } from 'react-native';
import { sendChat } from '@/actions';
import { latestByPlan, Message } from '@/components/blocks';
import { Composer, Content, Screen, Titlebar } from '@/components/chrome';
import { Btn, Card, LabelPill, Pill, T, Thinking } from '@/components/ui';
import { dparts, stuckReplies, t12 } from '@/lib/format';
import { go, goPlan, openPlan } from '@/nav';
import { useStore, useAction, store } from '@/store';
import { type } from '@/theme';

export default function ThreadScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { S, pending } = useStore();
  const act = useAction();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const t = (S?.threads || []).find(x => x.id === id);
  const count = t?.messages.length ?? 0;
  useEffect(() => { setTimeout(() => scroll.current?.scrollToEnd({ animated: false }), 0); }, [count, pending]);
  if (!S) return null;
  if (!t) return <Screen><Titlebar title="Adventure chat" /><Content><T style={type.body15}>This adventure chat isn’t available. It may have been cancelled or you’re no longer on it.</T></Content></Screen>;
  const latest = latestByPlan(t.messages);
  const sub = [dparts(t.date).long, t12(t.time), t.place].filter(Boolean).join(' · ');
  const p = S.plans.find(x => x.id === t.id), waiting = p?.isHost && p.state === 'awaiting_approval' && p.hasPendingChange, // fresh proposals show the PROPOSED card instead
    invitees = (p?.participants || []).filter(u => u.id !== S.me.id).length;
  const tailored = !!p?.suggestions?.length, replies = p ? (tailored ? p.suggestions! : stuckReplies(p)) : [];
  const send = act(async () => { const text = (store.drafts.message || '').trim(); if (text && !pending) await sendChat(text, t.id); });
  return (
    <Screen>
      <Titlebar title={t.title} sub={sub} subMuted right={<Pill onPress={() => openPlan(S.plans, t.id)}>Plan</Pill>} />
      <Content scrollRef={scroll} bottom accessibilityLabel="Adventure conversation">
        {t.messages.map((m, i) => <Message key={m.id || i} m={m} isLatestForPlan={latest[m.planId || ''] === i} isLast={i === t.messages.length - 1} h={{ onLog: (pid, r) => go(`/log/${encodeURIComponent(pid)}${r != null ? `?rating=${r}` : ''}`) }} />)}
        {waiting ? (
          <Card pad="pad14" sh={4} gap={8} accessibilityLabel="Waiting for your OK">
            <T style={type.eyebrow}>Waiting for your OK</T>
            <T style={type.body14}>{invitees === 1 ? 'Your friend can’t' : `Your ${invitees} friends can’t`} see this adventure until you approve it. Nothing goes out until you say go.</T>
            <Btn variant="primary" size="h48" style={{ alignSelf: 'flex-start' }} onPress={() => goPlan(t.id, p!.hasPendingChange ? 'changed' : 'approve')}>Review & send invites</Btn>
          </Card>
        ) : null}
        {p?.isHost && p.state === 'needs_decision' ? (
          <>
            <T style={type.meta12}>{tailored ? 'These would work for everyone:' : 'Nothing in the next two weeks fits everyone as is. Try one of these, or change who’s coming.'}</T>
            <View accessibilityLabel="Try a change" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {replies.map(text => <LabelPill key={text} onPress={pending ? undefined : act(() => sendChat(text, t.id))}>{text}</LabelPill>)}
            </View>
          </>
        ) : null}
        {pending ? <Thinking text="Your agent is on it…" /> : null}
      </Content>
      <Composer last label="Message your agent about this adventure" value={store.drafts.message || ''} onChangeText={v => { store.drafts.message = v; store.bump(); }} onSend={send} disabled={pending} placeholder="Change the time, add someone, anything" />
    </Screen>
  );
}
