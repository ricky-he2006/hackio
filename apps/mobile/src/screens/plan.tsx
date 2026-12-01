/** Plan screens 3–6, 12, 18 and "Change something", ported from public/app.js. */
import { router, Stack } from 'expo-router';
import HoldDetailScreen from './HoldDetail';
import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { API_URL } from '@/api/client';
import type { Plan, User } from '@/api/types';
import { Quote, RouteList, Slider, Stub, useColor, useNameOf } from '@/components/blocks';
import { Content, DateTimeField, Field, Footbar, Input, Labeled, Screen, SendButton, Select, TabBar, TextArea, Titlebar, type TabName } from '@/components/chrome';
import { BackIcon, CheckIcon, ChevronIcon, LoopIcon } from '@/components/icons';
import { Av, AvStack, Btn, Card, CheckRow, Col, CounterRow, DashedTop, Issue, LockNote, Pill, Row, Score, SpinRow, Sticker, T, Warn } from '@/components/ui';
import { dparts, firstRaw, group, lastEntry, names, plus, sortedItems, status, statusLine, stops, t12, typeTag } from '@/lib/format';
import { back, goPlan, goThread, planPath, replace, type PlanView } from '@/nav';
import { store, useStore, useAction } from '@/store';
import { colors, font, type } from '@/theme';

const OpenChat = ({ p }: { p: Plan }) => {
  const { S } = useStore();
  return (S?.threads || []).some(t => t.id === p.id) ? <Pill onPress={() => goThread(p.id)}>Open chat</Pill> : null;
};
const isMe = (u?: User | null) => !!u && u.id === store.get().S?.me.id;

async function cancelPlan(id: string) { await store.api('/plans/cancel', { planId: id }); await store.refresh(); replace(planPath(id, 'details')); }

/* 3 · Working it out */
function AgentRows({ p, u }: { p: Plan; u: User }) {
  const rows: ReactNode[] = [];
  for (let round = 1; round < p.round; round++) if (p.log.some(l => l.userId === u.id && l.round === round && l.type === 'counter')) rows.push(<CounterRow key={'r' + round}>{`Asked for another option. ${round === p.round - 1 ? 'Moved the plan.' : ''}`}</CounterRow>);
  const last = lastEntry(p, u.id);
  if (last?.type === 'checked') rows.push(<CheckRow key="l">Checked privately</CheckRow>);
  else if (last?.type === 'accept') rows.push(<CheckRow key="l">Time, budget and food work</CheckRow>);
  else if (last?.type === 'counter') rows.push(<CounterRow key="l">Asked for another option</CounterRow>);
  else if (p.state === 'negotiating') rows.push(<SpinRow key="l">{p.round > 1 ? 'Checking the new proposal' : 'Checking privately…'}</SpinRow>);
  else if (p.state === 'needs_decision') rows.push(<CounterRow key="l">Couldn’t make this one work</CounterRow>);
  return <>{rows}</>;
}
export function WorkingScreen({ p }: { p: Plan }) {
  const { S } = useStore();
  const act = useAction();
  const color = useColor(), nameOf = useNameOf();
  const sub = p.state === 'negotiating' ? `Rounding up your party · round ${Math.max(1, p.round)} of 3` : p.state === 'awaiting_approval' ? 'Everyone’s agent said yes' : p.state === 'needs_decision' ? 'Your call: nothing worked for everyone' : statusLine(p, S!.me);
  const list = stops(p.option), reason = p.candidates.find(c => c.place.id === p.option.place.id)?.reason;
  const people = [...p.participants].sort((a, b) => Number(isMe(b)) - Number(isMe(a)));
  const ready = p.state === 'awaiting_approval' && p.isHost, stuck = p.state === 'needs_decision' && p.isHost;
  const second = list[1] ? `, then ${list[1].label.replace(/^(Show at|Then) /, list[1].label.startsWith('Show') ? 'the show at ' : '')}` : '';
  return (
    <Screen>
      <Titlebar title={p.title} variant="plain" size="t30" sub={sub} subMuted right={<OpenChat p={p} />} />
      <Content contentStyle={{ paddingTop: 18 }}>
        <Card bg={colors.purple} pad="pad14" sh={4}>
          <T style={type.eyebrow}>The route so far</T>
          <T style={[type.h18, { marginTop: 4 }]}>{list[0].label} at {t12(p.option.time, false)}{second}</T>
          {reason ? <T style={{ marginTop: 4, fontSize: 13, lineHeight: 18 }}>{reason}.</T> : p.why[0] ? <T style={{ marginTop: 4, fontSize: 13, lineHeight: 18 }}>{p.why[0].author.split(' ')[0]} said “{p.why[0].quote}”</T> : null}
        </Card>
        {people.map(u => (
          <Card key={u.id} row gap={12} style={{ alignItems: 'flex-start', paddingVertical: 10, paddingHorizontal: 14 }} accessibilityLabel={nameOf(u)}>
            <Av user={u} size={34} bg={color(u)} />
            <Col gap={4} style={{ flex: 1 }}><T style={[type.body15, font('body', 700)]}>{nameOf(u)}</T><AgentRows p={p} u={u} /></Col>
          </Card>
        ))}
        {stuck ? <Issue>{p.issue || 'No option worked for everyone.'}</Issue> : null}
        {p.warnings.map(w => <Warn key={w}>{w}</Warn>)}
        <LockNote>Calendars and budgets stay private. Only yes, no or a new time is shared.</LockNote>
      </Content>
      <Footbar>
        {stuck ? <><Btn variant="primary" size="lg" flex onPress={() => goPlan(p.id, 'change')}>Change something</Btn><Btn size="lg" fit onPress={act(() => cancelPlan(p.id))}>Cancel</Btn></>
          : ready ? <><Btn variant="primary" size="lg" flex onPress={() => goPlan(p.id, p.hasPendingChange ? 'changed' : 'approve')}>See the route</Btn><Btn size="lg" flex onPress={act(() => cancelPlan(p.id))}>Cancel</Btn></>
          : p.state === 'negotiating' ? <Btn size="lg" flex shadow disabled>Still working it out…</Btn>
          : <Btn size="lg" flex shadow onPress={() => goPlan(p.id, 'details')}>See the route</Btn>}
      </Footbar>
    </Screen>
  );
}

/* 4 · You approve */
export function ApproveScreen({ p }: { p: Plan }) {
  const act = useAction();
  const color = useColor();
  const d = dparts(p.option.date), items = sortedItems(p);
  const [busy, setBusy] = useState(false);
  return (
    <Screen bg={colors.backdrop}>
      <View accessibilityElementsHidden style={{ height: 110, flexShrink: 0, paddingTop: 48, paddingHorizontal: 16, opacity: 0.4, overflow: 'hidden' }}>
        <T numberOfLines={1} style={{ ...font('display', 800, 28), fontSize: 28, lineHeight: 34 }}>{p.title}</T>
      </View>
      <View style={{ flex: 1, backgroundColor: colors.paper, borderTopWidth: 2, borderColor: colors.ink, borderTopLeftRadius: 22, borderTopRightRadius: 22, overflow: 'hidden' }}>
        <Content gap={16} contentStyle={{ paddingTop: 10, flexGrow: 1 }} accessibilityLabel="Route ready to send">
          <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={back} style={{ width: 40, height: 5, borderRadius: 999, backgroundColor: colors.ink, alignSelf: 'center' }} hitSlop={16} />
          <View>
            <Sticker isStatic lg text="Ready to go" tone="coral" tilt={-2} />
            <T accessibilityRole="header" style={[type.huge, { marginTop: 8 }]}>{d.long}, {t12(p.option.time)}</T>
          </View>
          <RouteList o={p.option} />
          <Row between gap={10}>
            <Row gap={10}><AvStack users={p.participants} size={32} colorFor={color} /><T style={[type.body14, font('body', 600)]}>Everyone’s free</T></Row>
            <T style={type.meta} accessibilityHint="Proposed meal allowance, not a verified menu price">~${p.option.allowance} each</T>
          </Row>
          <Card bg={colors.lav1} pad="pad14">
            <T style={[type.body15, font('body', 700)]}>{items.length} things sorted out privately</T>
            <Col gap={4} style={{ marginTop: 6 }}>{items.map(t => <View key={t} style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><CheckIcon /><T style={{ fontSize: 14, lineHeight: 20 }}>{t}</T></View>)}</Col>
          </Card>
          {p.warnings.map(w => <Warn key={w}>{w}</Warn>)}
          <Col gap={12} style={{ marginTop: 'auto' }}>
            <Btn variant="primary" size="lg" disabled={busy} onPress={act(async () => { setBusy(true); try { const revised = p.hasPendingChange; await store.api('/plans/approve', { planId: p.id, revision: p.revision }); await store.refresh(); replace(planPath(p.id, 'details')); store.showToast(revised ? 'Update sent. Anyone already in gets a quick reconfirm.' : 'Invites sent. Each friend hears from their own agent.'); } finally { setBusy(false); } })}>Send invites</Btn>
            <Row gap={10}>
              <Btn flex onPress={() => goPlan(p.id, 'change')}>Change something</Btn>
              <Btn flex disabled={busy} onPress={act(async () => { setBusy(true); try { await store.api('/plans/revise', { planId: p.id, another: true }); await store.refresh(); replace(planPath(p.id, 'working')); } finally { setBusy(false); } })}>Another route</Btn>
            </Row>
            <Btn onPress={act(() => cancelPlan(p.id))}>Cancel plan</Btn>
          </Col>
        </Content>
      </View>
    </Screen>
  );
}

async function rsvp(p: Plan, response: 'in' | 'out') {
  await store.api('/plans/rsvp', { planId: p.id, response });
  await store.refresh();
  replace(planPath(p.id, 'details'));
  store.showToast(response === 'in' ? 'You’re in.' : 'Got it. Only “can’t make it” was shared.');
}
async function tell(p: Plan, text: string) {
  if (!text) { store.showToast('Tell your agent what changed.'); return; }
  await store.api('/chat', { text, planId: p.id });
  delete store.drafts.tell;
  await store.refresh();
  replace(planPath(p.id, 'details'));
  store.showToast('Sent to your agent. The host only sees the new proposal.');
}

/* 5 · Invite (invitee) */
export function InviteScreen({ p }: { p: Plan }) {
  const { S } = useStore();
  const act = useAction();
  const color = useColor();
  const host = p.participants.find(u => u.id === p.hostId)!, going = p.participants.filter(u => p.rsvps[u.id] === 'in' && !isMe(u)), why = p.why[0], d = dparts(p.option.date), re = ['in', 'reconfirm'].includes(p.myRsvp || '');
  return (
    <Screen>
      <Content gap={16} contentStyle={{ paddingTop: 24, flexGrow: 1 }}>
        <Row gap={10}>
          {router.canGoBack() ? <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={back} style={{ width: 44, height: 44, marginLeft: -10, alignItems: 'center', justifyContent: 'center' }}><BackIcon /></Pressable> : null}
          <Av user={host} size={40} bg={color(host)} />
          <T style={[type.body15, { flex: 1 }]}><T style={font('body', 700)}>{firstRaw(host)}</T> {re ? 'updated your adventure' : 'invited you on an adventure'}</T>
        </Row>
        <Card radius={16} sh={5} gap={14} style={{ paddingVertical: 18, paddingHorizontal: 16 }}>
          <Sticker text="You’re free" tone="green" lg tilt={5} style={{ top: -12, right: 16 }} />
          <T accessibilityRole="header" style={type.huge}>{d.long}, {t12(p.option.time)}</T>
          <RouteList o={p.option} rail={false} />
          <T style={[type.meta, { marginTop: -4, marginLeft: 52 }]}>About ${p.option.allowance}</T>
          {why ? (
            <DashedTop gap={0}>
              <T style={type.eyebrow}>Why this one</T>
              <Quote size={28} style={{ marginTop: 4 }}>“{why.quote}”</Quote>
              <T style={[type.meta, { marginTop: 2 }]}>{why.authorId === S!.me.id ? 'You' : why.author.split(' ')[0]}{why.synthetic ? ', demo opinion' : `, in ${new Date(why.date).toLocaleDateString('en-US', { month: 'long' })}`}</T>
            </DashedTop>
          ) : null}
          {going.length ? <Row gap={10}><AvStack users={going} size={30} colorFor={color} /><T style={[type.body14, font('body', 600), { flex: 1 }]}>{names(going.map(firstRaw))} {going.length > 1 ? 'are' : 'is'} going</T></Row> : null}
        </Card>
        <Row gap={10}>
          <Btn variant="primary" size="lg" flex onPress={act(() => rsvp(p, 'in'))}>{re ? 'Still in' : 'I’m in'}</Btn>
          <Btn size="lg" flex onPress={act(() => rsvp(p, 'out'))}>Can’t make it</Btn>
        </Row>
        <Col gap={8} style={{ marginTop: 'auto' }}>
          <T style={[type.fieldLabel, { fontSize: 18 }]}>Need a change? Just say it.</T>
          <Row gap={8}>
            <Field paper accessibilityLabel="Need a change? Just say it." maxLength={500} placeholder={`can’t do ${t12(p.option.time, false)}, could do ${t12(plus(p.option.time, 30), false)}`} value={store.drafts.tell || ''} onChangeText={v => { store.drafts.tell = v; store.bump(); }} />
            <SendButton label="Send to your agent" onPress={act(() => tell(p, String(store.drafts.tell || '').trim()))} />
          </Row>
          <T style={type.meta}>{firstRaw(host)} only sees the new time, not your reason.</T>
        </Col>
      </Content>
    </Screen>
  );
}

/* 6 · Plan changed (host) */
export function ChangedScreen({ p }: { p: Plan }) {
  const act = useAction();
  const color = useColor(), nameOf = useNameOf();
  const { S } = useStore();
  const by = p.changeBy && !isMe(p.changeBy) ? p.changeBy : null, prev = p.previous, now = stops(p.option), before = prev ? stops(prev) : [];
  const samePlace = prev && prev.place.id === p.option.place.id && (prev.activity?.id || null) === (p.option.activity?.id || null), sameBudget = prev && prev.allowance === p.option.allowance;
  const yes = p.participants.filter(u => !isMe(u) && u.id !== by?.id && ['in', 'reconfirm'].includes(p.rsvps[u.id]));
  const timeChanged = prev && prev.time !== p.option.time;
  const lead = by ? (timeChanged ? `${firstRaw(by)} can’t do ${t12(prev!.time, false)}. Free at ${t12(p.option.time, false).replace(':00', '')}.` : `${firstRaw(by)} asked for a change.`) : 'You asked for a change.';
  const summary = [samePlace && sameBudget ? 'Same places, same budget.' : samePlace ? `Same places. Now about $${p.option.allowance} each.` : '', yes.length ? `${names(yes.map(firstRaw))} already said yes, so they get a quick reconfirm.` : ''].filter(Boolean).join(' ');
  const inRow = <Row gap={6}><CheckIcon /><T style={[font('body', 700), { color: colors.greenInk, fontSize: 14 }]}>In</T></Row>;
  const rsvpOf = (u: User) => isMe(u) ? inRow : u.id === by?.id ? <T style={{ color: colors.muted, fontSize: 14 }}>Waiting on your OK</T> : ['in', 'reconfirm'].includes(p.rsvps[u.id]) ? inRow : <T style={{ color: colors.muted, fontSize: 14 }}>Invited</T>;
  return (
    <Screen>
      <Content gap={16} contentStyle={{ paddingTop: 24, flexGrow: 1 }}>
        <View>
          {router.canGoBack() ? <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={back} style={{ width: 44, height: 44, marginLeft: -12, alignItems: 'center', justifyContent: 'center' }}><BackIcon /></Pressable> : null}
          <Sticker isStatic lg text="Needs your OK" tone="coral" tilt={-2} />
          <T accessibilityRole="header" style={[type.huge, { marginTop: 10 }]}>{timeChanged ? `Route changed: ${t12(p.option.time, false)}` : 'Plan changed'}</T>
        </View>
        <Card radius={16} pad="pad16" sh={4} gap={14}>
          <Row gap={10}><Av user={by || S!.me} size={34} bg={color(by || S!.me)} /><T style={[type.body15, { flex: 1 }]}>{lead}</T></Row>
          <View style={{ gap: 10 }}>
            {now.map((s, i) => {
              const b = before[i], moved = b && (b.time !== s.time || b.place.id !== s.place.id);
              return (
                <Row key={i} top gap={0}>
                  <T style={[type.meta, { width: 64, lineHeight: 22 }]}>{i === 0 ? s.label.split(' at ')[0] : group(s.place) === 'Live Events' ? 'Show' : 'Next'}</T>
                  <T style={{ flex: 1, fontSize: 15, lineHeight: 22, fontVariant: ['tabular-nums'] }}>
                    {moved ? <><T style={{ color: colors.muted, textDecorationLine: 'line-through', fontSize: 15 }}>{b.place.id !== s.place.id ? b.place.name : t12(b.time, false)}</T><T style={{ color: colors.muted, fontSize: 15 }}> → </T></> : null}
                    <T style={[font('body', 700), { fontSize: 15 }]}>{b && b.place.id !== s.place.id ? s.place.name + ', ' : ''}{t12(s.time)}</T>
                  </T>
                </Row>
              );
            })}
          </View>
          {summary ? <T style={type.meta}>{summary}</T> : null}
        </Card>
        <Col gap={12}>
          <Btn variant="primary" size="lg" onPress={act(async () => { await store.api('/plans/approve', { planId: p.id, revision: p.revision }); await store.refresh(); replace(planPath(p.id, 'details')); store.showToast('Update sent. Anyone already in gets a quick reconfirm.'); })}>Send update</Btn>
          {by && prev && p.participants.length > 2
            ? <Btn onPress={act(async () => { await store.api('/plans/drop', { planId: p.id, userId: by.id }); await store.refresh(); replace(planPath(p.id, 'details')); store.showToast('Kept the original plan.'); })}>{`Keep ${t12(prev.time, false)} without ${firstRaw(by)}`}</Btn>
            : <Btn onPress={() => goPlan(p.id, 'change')}>Change something</Btn>}
        </Col>
        <Card radius={16} row style={{ overflow: 'hidden', alignItems: 'stretch', marginTop: 'auto' }} accessibilityLabel="Who’s in">
          <Stub date={p.option.date} bg={colors.coral} big />
          <View style={{ flex: 1, gap: 10, paddingVertical: 14, paddingHorizontal: 16 }}>
            {p.participants.map(u => <Row key={u.id} between><T style={[font('body', 600), { fontSize: 14 }]}>{nameOf(u)}</T>{rsvpOf(u)}</Row>)}
          </View>
        </Card>
      </Content>
    </Screen>
  );
}

/* 12 · Adventure details */
async function addToCalendar(p: Plan) {
  const token = store.get().token;
  const response = await fetch(`${API_URL}/api/calendar?id=${encodeURIComponent(p.id)}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) throw new Error('Confirm the plan first.');
  const file = new File(Paths.cache, 'disco-plan.ics');
  file.write(await response.text());
  await Sharing.shareAsync(file.uri, { mimeType: 'text/calendar', UTI: 'com.apple.ical.ics' });
}
export function DetailsScreen({ p }: { p: Plan }) {
  const act = useAction();
  const color = useColor(), nameOf = useNameOf();
  const d = dparts(p.option.date), st = status(p);
  const [logOpen, setLogOpen] = useState(store.ui.open.has('log-' + p.id));
  const banner = p.isHost && p.state === 'awaiting_approval' && p.hasPendingChange ? (
    <Card row gap={10} style={{ paddingVertical: 10, paddingHorizontal: 12 }} onPress={() => goPlan(p.id, 'changed')}>
      <Sticker isStatic text="Needs your OK" tone="coral" tilt={-3} style={{ paddingHorizontal: 8, alignSelf: 'center' }} />
      <T style={[type.body14, font('body', 600), { flex: 1 }]}>{p.changeBy && !isMe(p.changeBy) ? `${firstRaw(p.changeBy)} moved it to ${t12(p.option.time, false)}` : 'Your change is ready'}</T>
      <T style={type.link}>Review</T>
    </Card>
  ) : p.state === 'negotiating' ? (
    <Card row gap={10} style={{ paddingVertical: 10, paddingHorizontal: 12 }} onPress={() => goPlan(p.id, 'working')}>
      <Sticker isStatic text="Working it out" tone="yellow" tilt={-3} style={{ paddingHorizontal: 8, alignSelf: 'center' }} />
      <T style={[type.body14, font('body', 600), { flex: 1 }]}>Agents are rechecking</T>
      <T style={type.link}>Watch</T>
    </Card>
  ) : !p.isHost && st.key === 'ok' ? <View><Sticker isStatic text="Needs your OK" tone="coral" tilt={-3} style={{ paddingHorizontal: 8 }} /></View>
    : p.state === 'needs_decision' ? <Issue>{p.issue || ''}</Issue> : null;
  const who = (u: User) => {
    const r = p.rsvps[u.id];
    if (p.hasPendingChange && p.changeBy?.id === u.id && !isMe(u)) return <T style={[font('body', 700), { fontSize: 13, color: colors.orangeInk }]}>Asked for {t12(p.option.time, false)}</T>;
    const [text, c] = r === 'in' ? ['In', colors.greenInk] : r === 'out' ? ['Can’t make it', colors.orangeInk] : r === 'reconfirm' ? ['Reconfirming', colors.muted] : r === 'pending' ? ['Invited', colors.muted] : ['Checking', colors.muted];
    return <T style={[font('body', 700), { fontSize: 13, color: c }]}>{text}</T>;
  };
  const cancel = p.isHost && !['cancelled', 'booked'].includes(p.state) ? <Btn key="cancel" size="h48" flex onPress={act(() => cancelPlan(p.id))}>Cancel plan</Btn> : null;
  const change = <Btn key="change" size="h48" flex onPress={() => goPlan(p.id, 'change')}>Change something</Btn>;
  const buttons: ReactNode[] = p.isHost && p.state === 'awaiting_approval' ? [change, cancel, <Btn key="go" variant="primary" size="h48" flex onPress={() => goPlan(p.id, p.hasPendingChange ? 'changed' : 'approve')}>{p.hasPendingChange ? 'Review change' : 'See the route'}</Btn>]
    : !p.isHost && st.key === 'ok' ? [<Btn key="out" size="h48" flex onPress={act(() => rsvp(p, 'out'))}>Can’t make it</Btn>, <Btn key="in" variant="primary" size="h48" flex onPress={act(() => rsvp(p, 'in'))}>{p.myRsvp === 'reconfirm' ? 'Still in' : 'I’m in'}</Btn>]
    : ['confirmed', 'booked'].includes(p.state) ? [p.state === 'confirmed' ? change : null, cancel, <Btn key="rate" variant="primary" size="h48" flex onPress={() => goPlan(p.id, 'rate')}>{p.myNightRating != null ? 'Your ratings' : 'Rate the night'}</Btn>]
    : p.isHost && ['invited', 'needs_decision'].includes(p.state) ? [<Btn key="change" variant="primary" size="h48" flex onPress={() => goPlan(p.id, 'change')}>Change something</Btn>, cancel] : [];
  const footer = buttons.filter(Boolean);
  const trio = footer.length > 2;
  const history = [...p.history].reverse().slice(0, 8);
  return (
    <Screen>
      <Titlebar title={p.title} size="t30" sub={`${d.short} · ${t12(p.option.time)} · ~$${p.option.allowance} each`} right={<OpenChat p={p} />} />
      <Content>
        {banner}
        <Card pad="pad14" sh={4} style={{ padding: 14 }} accessibilityLabel="Route">
          <T style={[type.eyebrow, { marginBottom: 10 }]}>The route</T>
          <RouteList o={p.option} actions party={p.participants.length} />
        </Card>
        <View accessibilityLabel="Who’s going">
          <T style={[type.eyebrow, { marginBottom: 8 }]}>Who’s going</T>
          <Col gap={8}>{p.participants.map(u => <Row key={u.id} gap={10}><Av user={u} size={30} bg={color(u)} /><T style={[font('body', 600), { flex: 1, fontSize: 14 }]}>{nameOf(u)}</T>{who(u)}</Row>)}</Col>
        </View>
        <View accessibilityLabel="History">
          <T style={[type.eyebrow, { marginBottom: 8 }]}>How it came together</T>
          <Col gap={6}>{history.map((h, i) => (
            <Row key={i} top gap={10}>
              <T style={{ width: 34, fontSize: 13, lineHeight: 18, color: colors.muted }}>{new Date(h.at).toLocaleDateString('en-US', { weekday: 'short' })}</T>
              <T style={{ flex: 1, fontSize: 13, lineHeight: 18 }}>{h.text.replace(/\b([01]\d|2[0-3]):([0-5]\d)\b/g, (_, hh, mm) => t12(`${hh}:${mm}`))}</T>
            </Row>
          ))}</Col>
        </View>
        {p.booking ? (
          <View style={{ backgroundColor: colors.green, borderWidth: 2, borderColor: colors.ink, borderRadius: 14, padding: 14, boxShadow: `4px 4px 0px ${colors.ink}` }}>
            <T style={type.eyebrow}>Demo booking · {p.booking.reference}</T>
            <T style={[type.body14, { marginTop: 4 }]}>{p.booking.note}</T>
          </View>
        ) : null}
        <Row wrap gap={8}>
          {p.isHost && p.state === 'confirmed' ? <Pill variant="primary" onPress={act(async () => { await store.api('/plans/book', { planId: p.id }); await store.refresh(); store.showToast('Demo confirmation created. No real reservation was made.'); })}>Preview booking</Pill> : null}
          {['confirmed', 'booked'].includes(p.state) ? <Pill onPress={act(() => addToCalendar(p))}>Add to calendar</Pill> : null}
          <Pill onPress={() => router.push(`/facts?planId=${encodeURIComponent(p.id)}`)}>Venue details</Pill>
        </Row>
        {p.log.length ? (
          <View>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: logOpen }} onPress={() => { const next = !logOpen; setLogOpen(next); if (next) store.ui.open.add('log-' + p.id); else store.ui.open.delete('log-' + p.id); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View style={{ transform: [{ rotate: logOpen ? '90deg' : '0deg' }] }}><ChevronIcon /></View>
              <T style={[font('body', 700), { fontSize: 13, lineHeight: 18 }]}>How the agents negotiated</T>
            </Pressable>
            {logOpen ? p.log.map((l, i) => <T key={i} style={{ marginTop: 6, fontSize: 13, lineHeight: 18, color: colors.muted }}>Round {l.round}: {l.userId ? `${nameOf(p.participants.find(u => u.id === l.userId))}’s agent: ` : ''}{l.text}</T>) : null}
          </View>
        ) : null}
        <T style={type.meta12}>{p.mode === 'local' ? 'Local demo agents check real constraints against your proposal.' : `Agent provider: ${p.mode}`} The cost is a proposed meal allowance, not a menu price.</T>
      </Content>
      {footer.length ? <Footbar tight trio={trio} style={{ paddingBottom: 12 }}>{footer.map(b => b)}</Footbar> : null}
      <TabBar active={store.ui.rootTab as TabName} />
    </Screen>
  );
}

/* Change something (host tweak or invitee message) */
export function ChangeScreen({ p }: { p: Plan }) {
  const { S } = useStore();
  const act = useAction();
  const [f, setF] = useState({ date: p.option.date, time: p.option.time, allowance: String(p.option.allowance), placeId: p.option.place.id, activityId: p.option.activity?.id || '' });
  if (!p.isHost) return (
    <Screen>
      <Titlebar title="Tell your agent" size="t30" />
      <Content gap={16}>
        <T style={type.body15}>Say what changed. Your agent turns it into a new constraint and reopens the plan. {firstRaw(p.participants.find(u => u.id === p.hostId))} only sees the new proposal.</T>
        <Col gap={16}>
          <TextArea hand accessibilityLabel="What changed?" style={{ height: 110 }} maxLength={500} placeholder={`can’t do ${t12(p.option.time, false)}, could do ${t12(plus(p.option.time, 30), false)}`} value={store.drafts.tell || ''} onChangeText={v => { store.drafts.tell = v; store.bump(); }} />
          <LockNote>Only your agent sees what you write.</LockNote>
          <Btn variant="primary" size="lg" onPress={act(() => tell(p, String(store.drafts.tell || '').trim()))}>Send to my agent</Btn>
        </Col>
      </Content>
    </Screen>
  );
  return (
    <Screen>
      <Titlebar title="Change something" size="t30" sub="Your guest list stays the same. Agents recheck with everyone." subMuted />
      <Content>
        <Col gap={16}>
          <Row gap={10}>
            <Labeled label="Day" style={{ flex: 1 }}><DateTimeField mode="date" label="Day" value={f.date} onChange={v => setF({ ...f, date: v })} /></Labeled>
            <Labeled label="Time" style={{ flex: 1 }}><DateTimeField mode="time" label="Time" value={f.time} onChange={v => setF({ ...f, time: v })} /></Labeled>
          </Row>
          <Labeled label="Proposed spend per person ($)"><Input keyboardType="number-pad" value={f.allowance} onChangeText={v => setF({ ...f, allowance: v })} /></Labeled>
          <Labeled label="Where"><Select label="Where" value={f.placeId} options={p.candidates.map(c => [c.place.id, c.place.name] as [string, string])} onChange={v => setF({ ...f, placeId: v })} /></Labeled>
          <Labeled label="After that (optional)"><Select label="After that" value={f.activityId} options={[['', 'Keep it to one stop'] as [string, string], ...(S?.activities || []).map(a => [a.id, a.name] as [string, string])]} onChange={v => setF({ ...f, activityId: v })} /></Labeled>
          <Btn variant="primary" size="lg" onPress={act(async () => { await store.api('/plans/revise', { planId: p.id, option: { ...f, allowance: Number(f.allowance) } }); await store.refresh(); replace(planPath(p.id, 'working')); })}>Recheck with everyone</Btn>
        </Col>
      </Content>
    </Screen>
  );
}

/* 18 · Rate the night */
export function RateScreen({ p }: { p: Plan }) {
  useStore();
  const act = useAction();
  const color = useColor();
  const list = stops(p.option), st = store.ui.nights[p.id] || {}, next = new Date(`${p.option.date}T12:00:00`);
  next.setDate(next.getDate() + 1);
  const dayAfter = next.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).toUpperCase();
  const mine = Object.fromEntries(p.nightRatings.filter(r => isMe(r.author)).map(r => [r.placeId, r.rating]));
  const saves = p.stopSaves[list[0].place.id] || 0;
  return (
    <Screen>
      {/* The rating slider drags sideways; iOS 26's full-screen back swipe would steal rightward drags. Edge swipe still works. */}
      <Stack.Screen options={{ fullScreenGestureEnabled: false }} />
      <Titlebar title={`How was ${p.title}?`} close size="t30" eyebrow={`${dayAfter} · The morning after`} />
      <Content contentStyle={{ paddingBottom: 0 }}>
        {list.map((s, i) => {
          const val = st[s.place.id] ?? mine[s.place.id], others = p.nightRatings.filter(r => r.placeId === s.place.id && !isMe(r.author));
          return (
            <Card key={s.place.id} pad="pad" sh={i === 0 ? 4 : undefined} gap={10}>
              <Row between gap={10}>
                <View style={{ flex: 1 }}>
                  <T style={type.meta12}>{t12(s.time, false)} · {group(s.place) === 'Eat & Drink' ? typeTag(s.place)[0] : group(s.place)}</T>
                  <T style={[font('body', 700), { fontSize: 17, lineHeight: 22 }]}>{s.place.name}</T>
                </View>
                <Score value={val ?? null} label="Your rating" />
              </Row>
              {val == null ? (
                <Row gap={8}>{([['9', 'Loved it'], ['7', 'It was fine'], ['4.5', 'Not for me']] as const).map(([v, l]) => <Btn key={v} flex size="h40" onPress={() => { (store.ui.nights[p.id] ||= {})[s.place.id] = Number(v); store.bump(); }}>{l}</Btn>)}</Row>
              ) : <Slider value={val} label={`Your rating for ${s.place.name}`} onChange={v => { (store.ui.nights[p.id] ||= {})[s.place.id] = v; store.bump(); }} />}
              {others.map((r, j) => (
                <Row key={j} gap={8}>
                  <Av user={r.author} size={22} bg={color(r.author)} />
                  <T style={{ flex: 1, fontSize: 13, lineHeight: 18 }}>{firstRaw(r.author)} gave it {r.rating.toFixed(1)} <Quote size={19}>“{r.quote.length > 40 ? r.quote.slice(0, 38) + '…' : r.quote}”</Quote></T>
                </Row>
              ))}
            </Card>
          );
        })}
        <Col gap={8}>
          <T style={[type.fieldLabel, { fontSize: 18 }]}>The night in one line</T>
          <TextArea hand accessibilityLabel="The night in one line" style={{ height: 70, paddingVertical: 8 }} maxLength={300} placeholder="Patio, then laughing till midnight." value={store.drafts['night-note'] || ''} onChangeText={v => { store.drafts['night-note'] = v; store.bump(); }} />
        </Col>
        <View style={{ backgroundColor: colors.lav1, borderWidth: 2, borderColor: colors.ink, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <LoopIcon />
          <T style={{ flex: 1, fontSize: 13, lineHeight: 18 }}><T style={[font('body', 700), { fontSize: 13 }]}>Your ratings make the next plan better.</T> {saves ? `${saves} friend${saves > 1 ? 's have' : ' has'} ${list[0].place.name} on their Want to try list.` : 'They show up in your friends’ feeds and picks.'}</T>
        </View>
        <View style={{ height: 6 }} />
      </Content>
      <Footbar col>
        <Btn variant="primary" size="lg" onPress={act(async () => {
          const stopsList = Object.entries(st).map(([placeId, rating]) => ({ placeId, rating }));
          if (!stopsList.length) { store.showToast('Rate at least one stop first.'); return; }
          await store.api('/plans/rate', { planId: p.id, stops: stopsList, note: store.drafts['night-note'] || '' });
          store.setDraft('night-note', null); store.clearNights(p.id);
          await store.refresh(); back(); store.showToast('Posted. Your friends will see it in their feed.');
        })}>Post to friends</Btn>
      </Footbar>
    </Screen>
  );
}

/** Picks the screen the web's router would show for this plan and view. */
export function PlanScreen({ p, view }: { p: Plan; view: PlanView }) {
  switch (view) {
    case 'working': return <WorkingScreen p={p} />;
    // A first proposal is a hold to review (HoldDetail mock); a revision after invites went out keeps the approve sheet.
    case 'approve': return p.isHost && ['awaiting_approval', 'negotiating'].includes(p.state) && !p.hasPendingChange ? <HoldDetailScreen p={p} /> : p.isHost && p.state === 'awaiting_approval' ? <ApproveScreen p={p} /> : <DetailsScreen p={p} />;
    case 'changed': return p.isHost && p.state === 'awaiting_approval' && p.hasPendingChange ? <ChangedScreen p={p} /> : <DetailsScreen p={p} />;
    case 'invite': return !p.isHost && p.canRsvp ? <InviteScreen p={p} /> : <DetailsScreen p={p} />;
    case 'change': return <ChangeScreen p={p} />;
    case 'rate': return <RateScreen p={p} />;
    default: return <DetailsScreen p={p} />;
  }
}

