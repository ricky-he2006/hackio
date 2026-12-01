/** Adventures: List, and Calendar (the v1 Calendar mock, components/WeekView). */
import { View } from 'react-native';
import { openCrew } from '@/actions';
import { AdvCard } from '@/components/blocks';
import WeekView from '@/components/WeekView';
import { Content, Screen, TabBar, Titlebar } from '@/components/chrome';
import { PlusIcon } from '@/components/icons';
import { Btn, Card, EmptyCard, Pill, Score, Seg, T } from '@/components/ui';
import { dparts, names, status, todayISO } from '@/lib/format';
import { goPlan } from '@/nav';
import { useStore, store } from '@/store';
import type { Plan } from '@/api/types';
import { font, type } from '@/theme';

function PastRow({ p }: { p: Plan }) {
  const { S } = useStore();
  const others = p.participants.filter(u => u.id !== S!.me.id).map(u => u.name.split(' ')[0]), rateable = ['confirmed', 'booked'].includes(p.state);
  return (
    <Card row gap={12} style={{ paddingVertical: 10, paddingHorizontal: 12 }} onPress={() => goPlan(p.id, rateable && p.myNightRating == null ? 'rate' : 'details')}>
      <View style={{ flex: 1 }}>
        <T style={[type.body15, font('body', 700)]}>{p.title}</T>
        <T style={type.meta12}>{[dparts(p.option.date).md, p.option.place.name, others.length ? `with ${names(others)}` : ''].filter(Boolean).join(' · ')}</T>
      </View>
      {p.myNightRating != null ? <Score value={p.myNightRating} size="s44" label="Your rating" /> : rateable ? <Pill disabled style={{ opacity: 1 }}>Rate it</Pill> : <T style={type.meta12}>{status(p).label}</T>}
    </Card>
  );
}

export default function AdventuresScreen() {
  const { S } = useStore();
  if (!S) return null;
  const today = todayISO(), rank = (p: Plan) => (status(p).key === 'ok' ? 0 : 1);
  const upcoming = S.plans.filter(p => p.option.date >= today).sort((a, b) => rank(a) - rank(b) || a.option.date.localeCompare(b.option.date));
  const past = S.plans.filter(p => p.option.date < today).sort((a, b) => b.option.date.localeCompare(a.option.date));
  return (
    <Screen>
      <Titlebar title="Adventures" back={false} variant="top" right={<Pill variant="primary" size="h44" shadow onPress={() => openCrew()}><PlusIcon />New</Pill>} />
      <Content gap={18}>
        <Seg options={[['list', 'List'], ['calendar', 'Calendar']]} value={store.ui.adv} onChange={v => { store.ui.adv = v; store.bump(); }} />
        {store.ui.adv === 'calendar' ? <WeekView /> : (
          <>
            <T accessibilityRole="header" style={[type.eyebrow, { marginBottom: -4 }]}>Upcoming</T>
            {upcoming.length ? upcoming.map(p => <AdvCard key={p.id} p={p} />) : (
              <EmptyCard title="The group chat could never." body="Pick your people. Your agents handle the back-and-forth.">
                <Btn variant="primary" size="h48" style={{ width: '100%' }} onPress={() => openCrew()}>Start an adventure</Btn>
              </EmptyCard>
            )}
            {past.length ? <><T accessibilityRole="header" style={[type.eyebrow, { marginBottom: -6 }]}>Past</T>{past.map(p => <PastRow key={p.id} p={p} />)}</> : null}
          </>
        )}
      </Content>
      <TabBar active="adventures" />
    </Screen>
  );
}
