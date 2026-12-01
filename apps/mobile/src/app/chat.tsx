/** Screens 1, 2, 17 · Chat (the main conversation with your agent). */
import { useEffect, useRef, type ComponentRef } from 'react';
import { ScrollView, View } from 'react-native';
import { ensureLocation, openCrew, planMatch, proactiveRespond, proactiveStart, sendChat } from '@/actions';
import { latestByPlan, MatchCard, Message, ProactiveCard } from '@/components/blocks';
import { Brandbar, Composer, Content, IconCircle, MeButton, Screen, TabBar } from '@/components/chrome';
import { CommentIcon } from '@/components/icons';
import { LabelPill, T, Thinking } from '@/components/ui';
import { firstRaw, canPlan } from '@/lib/format';
import { go } from '@/nav';
import { useStore, useAction, store } from '@/store';
import { type } from '@/theme';
import WelcomeScreen from './welcome';
import CompanionSetup from '@/screens/CompanionSetup';

export default function ChatScreen() {
  const { S, pending } = useStore();
  const act = useAction();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const count = S?.chat.length ?? 0;
  useEffect(() => { setTimeout(() => scroll.current?.scrollToEnd({ animated: false }), 0); }, [count, pending]);
  if (!S) return null;
  // Onboarding: step 1 creates the companion, step 2 is taste (the welcome screen until Phase 4 replaces it).
  if (!S.me.companion) return <CompanionSetup />;
  if (!S.me.onboarded && !store.ui.skipWelcome) return <WelcomeScreen />;

  const latest = latestByPlan(S.chat);
  const friends = S.friends.filter(canPlan).slice(0, 2);
  const ideas = ['matcha near me, open saturdays, good for a first date', friends.length ? `plan something saturday night with ${friends.map(f => f.name.split(' ')[0].toLowerCase()).join(' and ')}. something fun, not too pricey` : '', 'what do you remember about me?'].filter(Boolean);
  const working = S.plans.some(p => p.isHost && p.state === 'negotiating');
  const send = act(async () => { const text = (store.drafts.message || '').trim(); if (text && !pending) await sendChat(text); });
  const handlers = {
    onCrewPick: (m: any) => { const d = m.draft || {}; openCrew({ friends: d.friends || [], placeId: d.placeId || null, placeName: d.place || null, query: d.query || 'restaurants', draft: d }); },
    onMemory: act(async (save: boolean) => { await store.api('/memory', { action: save ? 'save' : 'skip', pendingId: S.me.pendingMemory!.id }); await store.refresh(); }),
    onForget: act(async (id: string) => { await store.api('/memory', { action: 'forget', memoryId: id }); await store.refresh(); }),
    onLog: (placeId: string, rating?: number) => go(`/log/${encodeURIComponent(placeId)}${rating != null ? `?rating=${rating}` : ''}`),
  };
  return (
    <Screen>
      <Brandbar right={<><IconCircle label="All chats and adventures" onPress={() => go('/chats')}><CommentIcon /></IconCircle><MeButton /></>} />
      <Content scrollRef={scroll} bottom accessibilityLabel="Conversation">
        {!S.chat.length ? (
          <>
            <T style={type.body15}>Hey {firstRaw(S.me)}. Ask for a spot your friends vouch for, or tell me who you want to plan with. Nothing goes out until you say go.</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{ideas.map(t => <LabelPill key={t} onPress={act(() => sendChat(t))}>{t}</LabelPill>)}</View>
          </>
        ) : null}
        {store.ui.locationStatus !== 'live' ? (
          <T style={type.meta}>Near me uses the OSU demo location until you allow location. <T accessibilityRole="link" style={type.link} onPress={act(async () => { store.setUI({ locationStatus: 'fallback', location: null }); await ensureLocation(); await store.refresh(); store.showToast(store.ui.location ? 'Using your location for near-me picks.' : 'Using the OSU demo location.'); })}>Use my location</T></T>
        ) : null}
        {S.chat.map((m, i) => <Message key={m.id || i} m={m} isLatestForPlan={latest[m.planId || ''] === i} isLast={i === S.chat.length - 1} h={handlers} />)}
        {pending ? <Thinking text="Your agent is on it…" /> : null}
        {(S.proactive?.opportunities || []).filter(o => ['awaiting_interest', 'deferred', 'consented'].includes(o.status)).map(o => (
          <ProactiveCard key={o.id} o={o} onRespond={r => act(() => proactiveRespond(o.id, r))()} onStart={act(() => proactiveStart(o.id))} />
        ))}
        {S.matches.map(m => (
          <MatchCard key={m.place.id} m={m} onPlan={act(() => planMatch(m.place.id))} onDismiss={act(async () => { await store.api('/matches/dismiss', { placeId: m.place.id }); await store.refresh(); store.showToast('Hidden for two weeks.'); })} />
        ))}
      </Content>
      <Composer label="Message your agent" value={store.drafts.message || ''} onChangeText={t => { store.drafts.message = t; store.bump(); }} onSend={send} disabled={pending} placeholder={working ? 'Add someone, change the time, anything' : 'Where to? Ask or plan anything'} />
      <TabBar active="chat" />
    </Screen>
  );
}
