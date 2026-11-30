/** Screen 11 · Adventures (List / Calendar). The Calendar view is replaced by the v1 Calendar mock in Phase 5. */
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { openCrew } from '@/actions';
import { AdvCard } from '@/components/blocks';
import { Content, DateTimeField, IconCircle, Input, Labeled, Screen, TabBar, Titlebar } from '@/components/chrome';
import { BackIcon, LockIcon, PlusIcon } from '@/components/icons';
import { Btn, Card, EmptyCard, Pill, Row, Score, Seg, T } from '@/components/ui';
import { dparts, names, status, t12, todayISO } from '@/lib/format';
import { go, goPlan } from '@/nav';
import { useStore, useAction, store } from '@/store';
import type { Plan } from '@/api/types';
import { colors, font, type } from '@/theme';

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

const Dot = ({ bg, busy, size = 7, border = colors.ink }: { bg?: string; busy?: boolean; size?: number; border?: string }) => (
  <View style={{ width: size, height: size, borderRadius: 999, borderWidth: 1, borderColor: border, backgroundColor: busy ? colors.ink : bg, opacity: busy ? 0.55 : 1 }} />
);

function CalendarView() {
  const { S } = useStore();
  const act = useAction();
  const today = todayISO(), day = store.ui.calDay || today, month = store.ui.calMonth || day.slice(0, 7);
  const [busyForm, setBusyForm] = useState({ title: '', start: '18:00', end: '21:00' });
  if (!S) return null;
  const [y, m] = month.split('-').map(Number), first = new Date(y, m - 1, 1), days = new Date(y, m, 0).getDate();
  const iso = (n: number) => `${month}-${String(n).padStart(2, '0')}`;
  const shift = (k: number) => { const d = new Date(y, m - 1 + k, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
  const plansOn = (d: string) => S.plans.filter(p => p.option.date === d && p.state !== 'cancelled').sort((a, b) => a.option.time.localeCompare(b.option.time));
  const busyOn = (d: string) => (S.me.calendar || []).filter(b => b.date === d);
  const setMonth = (v: string) => store.setUI({ calMonth: v, calDay: v === today.slice(0, 7) ? today : `${v}-01` });
  const cells: (number | null)[] = [...Array(first.getDay()).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  const pv = S.me.private, dp = dparts(day), usual = pv.days.includes(dp.long), busy = busyOn(day);
  return (
    <>
      <Card radius={16} pad="pad16" sh={4} gap={10}>
        <Row between>
          <IconCircle label="Previous month" onPress={() => setMonth(shift(-1))}><BackIcon /></IconCircle>
          <T style={type.h19}>{first.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</T>
          <IconCircle label="Next month" onPress={() => setMonth(shift(1))}><BackIcon flip /></IconCircle>
        </Row>
        <View accessibilityLabel="Days" style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 4 }}>
          {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((w, i) => <View key={'w' + i} style={{ width: `${100 / 7}%`, alignItems: 'center' }}><T style={{ ...font('body', 700), fontSize: 11, color: colors.muted, letterSpacing: 0.44 }}>{w}</T></View>)}
          {cells.map((n, i) => {
            if (n == null) return <View key={'e' + i} style={{ width: `${100 / 7}%` }} />;
            const d = iso(n), on = d === day, dots = [...plansOn(d).map(p => ({ bg: status(p).bg, busy: false })), ...busyOn(d).map(() => ({ bg: undefined, busy: true }))].slice(0, 3);
            return (
              <View key={d} style={{ width: `${100 / 7}%`, paddingHorizontal: 2 }}>
                <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${dparts(d).short}${dots.length ? ', has events' : ''}`} onPress={() => { store.ui.calDay = d; store.bump(); }}
                  style={[{ height: 44, borderRadius: 10, borderWidth: 2, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center', gap: 2 }, d === today && { borderColor: colors.ink }, on && { backgroundColor: colors.ink }]}>
                  <T style={[{ ...font('body', 700), fontSize: 15 }, d < today && { color: colors.muted }, on && { color: colors.paper }]}>{n}</T>
                  <View style={{ flexDirection: 'row', gap: 3, height: 7 }}>{dots.map((x, j) => <Dot key={j} bg={x.bg} busy={x.busy} border={on ? colors.paper : colors.ink} />)}</View>
                </Pressable>
              </View>
            );
          })}
        </View>
        <Row wrap gap={8}>
          {([['#79D18A', 'Confirmed'], ['#FF6F59', 'Needs you'], ['#FFD666', 'Working']] as const).map(([c, l]) => <Row key={l} gap={5}><Dot bg={c} size={9} /><T style={type.meta12}>{l}</T></Row>)}
          <Row gap={5}><Dot busy size={9} /><T style={type.meta12}>Busy</T></Row>
        </Row>
      </Card>
      <T style={[type.eyebrow, { marginBottom: -4 }]}>{dp.long}, {dp.md}</T>
      <T style={type.meta}>{usual ? `Usually free ${t12(pv.start)} – ${t12(pv.end)}` : 'Not one of your usual free days'}. <T accessibilityRole="link" style={type.link} onPress={() => go('/settings')}>Change</T></T>
      {plansOn(day).map(p => <AdvCard key={p.id} p={p} />)}
      {busy.map(b => (
        <Card key={b.id} row gap={10} style={{ paddingVertical: 10, paddingHorizontal: 12 }}>
          <Dot busy size={9} />
          <View style={{ flex: 1 }}><T style={[type.body15, font('body', 700)]}>{b.title}</T><T style={type.meta12}>{t12(b.start)} – {t12(b.end)}</T></View>
          <Pill accessibilityLabel={`Remove ${b.title}`} onPress={act(async () => { await store.api('/calendar/block', { remove: b.id }); await store.refresh(); store.showToast('Busy time removed.'); })}>Remove</Pill>
        </Card>
      ))}
      {!plansOn(day).length && !busy.length ? <T style={type.meta}>Nothing planned.</T> : null}
      {day >= today ? (
        <Card radius={16} pad="pad16" gap={16}>
          <Row gap={8}><LockIcon /><T style={type.eyebrow}>Busy time · only you see this</T></Row>
          <Labeled label="What is it?"><Input maxLength={60} placeholder="e.g. Chem midterm" value={busyForm.title} onChangeText={v => setBusyForm({ ...busyForm, title: v })} /></Labeled>
          <Row gap={10}>
            <Labeled label="From" style={{ flex: 1 }}><DateTimeField mode="time" label="From" value={busyForm.start} onChange={v => setBusyForm({ ...busyForm, start: v })} /></Labeled>
            <Labeled label="Until" style={{ flex: 1 }}><DateTimeField mode="time" label="Until" value={busyForm.end} onChange={v => setBusyForm({ ...busyForm, end: v })} /></Labeled>
          </Row>
          <Btn variant="primary" onPress={act(async () => { await store.api('/calendar/block', { date: day, ...busyForm }); setBusyForm({ title: '', start: '18:00', end: '21:00' }); await store.refresh(); store.showToast('Busy time added. Your agent will plan around it.'); })}>Add busy time</Btn>
          <T style={type.meta}>Your agent plans around it and just tells the group “another time is needed”. Adventures you’ve said yes to count as busy automatically.</T>
        </Card>
      ) : null}
    </>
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
        {store.ui.adv === 'calendar' ? <CalendarView /> : (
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
