/** Adventures › Calendar (docs/mocks/Calendar.dc.html): a "plans to review" banner, a week strip, and a day timeline.
 *  A Week/Month switch adds a month grid (not in the mock): marks for plans, invites and busy days, and the month's
 *  plans listed below; tapping a day opens it in the week view.
 *  Your calendar's events (busy time) are striped gray, holds are dashed lavender. Apple events show titles from the phone itself;
 *  the server only ever has their times. */
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Wearing } from './Companion';
import { Stripes } from './Stripes';
import { DateTimeField, Input, Labeled } from './chrome';
import { Btn, Card, Row, Seg, T } from './ui';
import { LockIcon } from './icons';
import { appleDayEvents, appleEnabled, type LocalEvent } from '@/lib/appleCalendar';
import { planRoute, t12 } from '@/lib/format';
import { go, goPlan } from '@/nav';
import { store, useAction, useStore } from '@/store';
import { colors, font, type } from '@/theme';

const INK = colors.ink, HOUR_H = 52, FIRST = 8, LAST = 23;
const BUSY = '#E4E1DA', BUSY_LINE = '#D3CEC3';
/** The month grid's busy mark: a small striped square, so it doesn't rely on gray alone. */
const BusyMark = () => <View style={{ width: 9, height: 9, borderRadius: 2, overflow: 'hidden' }}><Stripes bg={colors.paper} color={INK} gap={4} width={1.5} /></View>;
type Ev = { source: 'google' | 'apple' | 'disco'; start: string; end: string; allDay: boolean; title: string | null; id?: string };
type Hold = { planId: string; title: string; start: string; end: string; kind: 'proposed' | 'plan' | 'habit'; state: string; isHost: boolean; others: string[]; myRsvp: string | null; note?: string };
interface Week { start: string; events: Ev[]; holds: Hold[]; review: string[] }

const iso = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
const addDays = (date: string, n: number) => { const d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const monday = (date: string) => { const d = new Date(`${date}T12:00:00Z`); return addDays(date, -((d.getUTCDay() + 6) % 7)); };
/** Hours and minutes in New York for an instant. */
const hm = (s: string) => { const t = new Date(s).toLocaleTimeString('en-GB', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }); const [h, m] = t.split(':').map(Number); return h + m / 60; };
const dayOf = (s: string) => new Date(s).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
const clock = (s: string) => t12(new Date(s).toLocaleTimeString('en-GB', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })).toUpperCase();
const range = (a: string, b: string) => { const x = clock(a), y = clock(b); return x.slice(-2) === y.slice(-2) ? `${x.slice(0, -3)}–${y}` : `${x} – ${y}`; };
const SOURCE: Record<string, string> = { google: 'Google Calendar', apple: 'Apple Calendar', disco: 'Busy time' };
const chev = (d: string) => <Svg width={18} height={18} viewBox="0 0 24 24" fill="none"><Path d={d} stroke={INK} strokeWidth={2.5} /></Svg>;

/** Side-by-side columns for overlapping blocks. */
function lanes<T extends { top: number; bottom: number }>(items: T[]) {
  const sorted = [...items].sort((a, b) => a.top - b.top), out: (T & { lane: number; lanes: number })[] = [];
  let group: (T & { lane: number; lanes: number })[] = [], end = -1;
  const close = () => { const n = Math.max(1, ...group.map(g => g.lane + 1)); group.forEach(g => (g.lanes = n)); out.push(...group); group = []; };
  for (const it of sorted) {
    if (it.top >= end) { close(); end = -1; }
    const used = new Set(group.filter(g => g.bottom > it.top).map(g => g.lane));
    let lane = 0; while (used.has(lane)) lane++;
    group.push({ ...it, lane, lanes: 1 }); end = Math.max(end, it.bottom);
  }
  close(); return out;
}

export default function WeekView() {
  const { S } = useStore();
  const act = useAction();
  const today = iso(new Date());
  const [weekStart, setWeekStart] = useState(monday(today));
  const [day, setDay] = useState(today);
  const [week, setWeek] = useState<Week | null>(null);
  const [local, setLocal] = useState<LocalEvent[]>([]);
  const [adding, setAdding] = useState(false);
  const [busyForm, setBusyForm] = useState({ title: '', start: '18:00', end: '21:00' });
  const view = store.ui.cal;
  const [month, setMonth] = useState(today.slice(0, 7));
  const [monthData, setMonthData] = useState<Week | null>(null);
  const grid = monthGrid(month);
  const load = useCallback(() => {
    if (view === 'month') store.api<Week>(`/calendar/week?start=${grid.start}&days=${grid.days}`).then(setMonthData).catch(e => store.showToast(e.message));
    else store.api<Week>(`/calendar/week?start=${weekStart}`).then(setWeek).catch(e => store.showToast(e.message));
  }, [view, weekStart, grid.start, grid.days]);
  useFocusEffect(load);
  useEffect(load, [load, S?.revision]);
  useEffect(() => { appleEnabled().then(on => (on ? appleDayEvents(day) : [])).then(setLocal).catch(() => setLocal([])); }, [day, S?.revision]);
  if (!S) return null;
  const c = S.me.companion;

  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  // Apple events: titles from the phone when calendar access is on; otherwise the server's untitled busy times.
  const evs: Ev[] = [...(week?.events || []).filter(e => dayOf(e.start) === day && (e.source !== 'apple' || !local.length)), ...local.map(e => ({ ...e, source: 'apple' as const }))];
  const holds = (week?.holds || []).filter(h => dayOf(h.start) === day);
  const allDay = evs.filter(e => e.allDay);
  const blocks = lanes([
    ...evs.filter(e => !e.allDay).map(e => ({ kind: 'event' as const, e, top: Math.max(FIRST, hm(e.start)), bottom: Math.min(LAST + 1, dayOf(e.end) > day ? 24 : hm(e.end)) })),
    ...holds.map(h => ({ kind: 'hold' as const, h, top: hm(h.start), bottom: hm(h.end) })),
  ].filter(b => b.bottom > b.top));
  const review = (view === 'month' ? monthData : week)?.review || [];
  const setView = (v: 'week' | 'month') => { if (v === 'month') setMonth(day.slice(0, 7)); store.ui.cal = v; store.bump(); };
  const openDay = (d: string) => { setDay(d); setWeekStart(monday(d)); store.ui.cal = 'week'; store.bump(); };
  const openFirst = () => { const p = S.plans.find(x => x.id === review[0]); if (p) goPlan(p.id, planRoute(p)); };
  const span = `${new Date(`${weekStart}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })} – ${new Date(`${addDays(weekStart, 6)}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })}`;

  return (
    <View style={{ gap: 12 }}>
      {review.length ? (
        <Pressable accessibilityRole="button" onPress={openFirst} style={{ borderWidth: 2, borderColor: INK, borderRadius: 14, backgroundColor: colors.yellow, boxShadow: `4px 4px 0px ${INK}`, paddingVertical: 10, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          {c ? <Wearing c={c} catalog={S.catalog} size={40} /> : null}
          <T style={{ flex: 1, ...font('body', 700), fontSize: 15 }}>{review.length} plan{review.length === 1 ? '' : 's'} to review</T>
          {chev('M9 6l6 6-6 6')}
        </Pressable>
      ) : null}

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        {view === 'month' ? (
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Previous month" onPress={() => setMonth(shiftMonth(month, -1))} hitSlop={10}>{chev('M15 6l-6 6 6 6')}</Pressable>
            <T style={{ fontSize: 13, color: colors.muted, ...font('body', 600) }}>{monthName(month)}</T>
            <Pressable accessibilityRole="button" accessibilityLabel="Next month" onPress={() => setMonth(shiftMonth(month, 1))} hitSlop={10}>{chev('M9 6l6 6-6 6')}</Pressable>
          </View>
        ) : (
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Previous week" onPress={() => { const w = addDays(weekStart, -7); setWeekStart(w); setDay(w); }} hitSlop={10}>{chev('M15 6l-6 6 6 6')}</Pressable>
            <T style={{ fontSize: 13, color: colors.muted, ...font('body', 600) }}>{span}</T>
            <Pressable accessibilityRole="button" accessibilityLabel="Next week" onPress={() => { const w = addDays(weekStart, 7); setWeekStart(w); setDay(w); }} hitSlop={10}>{chev('M9 6l6 6-6 6')}</Pressable>
          </View>
        )}
        <Seg compact options={[['week', 'Week'], ['month', 'Month']]} value={view} onChange={setView} />
      </View>
      {view === 'month' ? <MonthGrid month={month} grid={grid} data={monthData} today={today} onDay={openDay} /> : <>
      <View style={{ flexDirection: 'row', gap: 4 }}>
        {days.map(d => {
          const on = d === day, dt = new Date(`${d}T12:00:00Z`);
          const has = (week?.holds || []).some(h => h.kind !== 'habit' && dayOf(h.start) === d);
          return (
            <Pressable key={d} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={dt.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' })} onPress={() => setDay(d)}
              style={[{ flex: 1, alignItems: 'center', gap: 2, paddingVertical: 6 }, on && { borderWidth: 2, borderColor: INK, borderRadius: 12, backgroundColor: colors.purple }]}>
              <T style={{ fontSize: 12, lineHeight: 16, color: on ? INK : colors.muted, ...font('body', on ? 700 : 400) }}>{dt.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' })}</T>
              <T style={{ fontSize: 16, lineHeight: 20, ...font('body', 700) }}>{dt.getUTCDate()}</T>
              {has && !on ? <View style={{ position: 'absolute', bottom: 1, width: 5, height: 5, borderRadius: 99, backgroundColor: INK }} /> : null}
            </Pressable>
          );
        })}
      </View>

      {allDay.length ? <Row wrap gap={6}>{allDay.map((e, i) => (
        <View key={i} style={{ height: 34, justifyContent: 'center', paddingHorizontal: 12, borderWidth: 2, borderColor: INK, borderRadius: 999, overflow: 'hidden' }}>
          <Stripes bg={BUSY} color={BUSY_LINE} />
          <T style={{ ...font('body', 700), fontSize: 14 }}>{e.title || 'Busy all day'}</T>
        </View>
      ))}</Row> : null}
      <View style={{ position: 'relative', height: (LAST - FIRST + 1) * HOUR_H }}>
        {Array.from({ length: LAST - FIRST + 1 }, (_, i) => FIRST + i).map(h => (
          <View key={h} style={{ height: HOUR_H, flexDirection: 'row', gap: 8, borderTopWidth: 1, borderColor: '#E4E1DA' }}>
            <T style={{ width: 40, fontSize: 11, color: colors.muted, paddingTop: 2 }}>{h % 12 || 12} {h < 12 ? 'AM' : 'PM'}</T>
          </View>
        ))}
        {blocks.map((b, i) => {
          const top = (b.top - FIRST) * HOUR_H + 2, height = Math.max(26, (b.bottom - b.top) * HOUR_H - 4);
          const width = `${100 / b.lanes}%` as const, left = `${(100 / b.lanes) * b.lane}%` as const;
          const frame = { position: 'absolute' as const, top, height, left: 50, right: 0 };
          const inner = { position: 'absolute' as const, top: 0, bottom: 0, width, left, paddingRight: b.lanes > 1 ? 4 : 0 };
          if (b.kind === 'event') return (
            <View key={i} style={frame}><View style={inner}>
              <View style={{ flex: 1, borderWidth: 2, borderColor: INK, borderRadius: 10, backgroundColor: BUSY, paddingVertical: height > 40 ? 6 : 2, paddingHorizontal: 10, overflow: 'hidden' }}>
                <Stripes bg={BUSY} color={BUSY_LINE} />
                <T numberOfLines={1} style={{ ...font('body', 700), fontSize: 14, lineHeight: 17 }}>{b.e.title || 'Busy'}</T>
                {height > 40 ? <T numberOfLines={1} style={{ fontSize: 12, lineHeight: 16, color: '#4A4558' }}>{range(b.e.start, b.e.end)} · {SOURCE[b.e.source]}</T> : null}
              </View>
            </View></View>
          );
          const h = b.h, proposed = h.kind === 'proposed';
          // Suggested habit time: dashed cream, opens the Habits tab to check in.
          if (h.kind === 'habit') return (
            <View key={i} style={frame}><View style={inner}>
              <Pressable accessibilityRole="button" accessibilityLabel={`Habit: ${h.title}, ${range(h.start, h.end)}${h.note ? `, ${h.note}` : ''}`} onPress={() => { store.ui.ptab = 'habits'; store.bump(); go('/you'); }}
                style={{ flex: 1, borderWidth: 2, borderStyle: 'dashed', borderColor: INK, borderRadius: 10, backgroundColor: colors.cream, paddingVertical: 6, paddingHorizontal: 10, gap: 2, overflow: 'hidden' }}>
                <T style={{ ...font('body', 800), fontSize: 11, lineHeight: 14, letterSpacing: 0.44, color: '#4A4558' }}>HABIT</T>
                <T numberOfLines={1} style={{ ...font('body', 700), fontSize: 14, lineHeight: 17 }}>{h.title}</T>
                {height > 56 ? <T numberOfLines={1} style={{ fontSize: 12, lineHeight: 16, color: '#4A4558' }}>{range(h.start, h.end)}{h.note ? ` · ${h.note}` : ''}</T> : null}
              </Pressable>
            </View></View>
          );
          return (
            <View key={i} style={frame}><View style={inner}>
              <Pressable accessibilityRole="button" accessibilityLabel={`${proposed ? 'Proposed' : 'Plan'}: ${h.title}, ${range(h.start, h.end)}`} onPress={() => { const p = S.plans.find(x => x.id === h.planId); if (p) goPlan(p.id, planRoute(p)); }}
                style={{ flex: 1, borderWidth: 2, borderStyle: proposed ? 'dashed' : 'solid', borderColor: INK, borderRadius: 10, backgroundColor: proposed ? colors.lav1 : colors.lav2, paddingVertical: 6, paddingHorizontal: 10, gap: 2, overflow: 'hidden' }}>
                <T style={{ ...font('body', 800), fontSize: 11, lineHeight: 14, letterSpacing: 0.44, color: '#4A4558' }}>{proposed ? (h.isHost ? 'PROPOSED' : 'INVITE') : 'PLAN'}</T>
                <T numberOfLines={1} style={{ ...font('body', 700), fontSize: 14, lineHeight: 17 }}>{h.title}</T>
                {height > 56 ? <T numberOfLines={1} style={{ fontSize: 12, lineHeight: 16, color: '#4A4558' }}>{range(h.start, h.end)}{h.others.length ? ` · + ${h.others.join(', ')}` : ''}</T> : null}
              </Pressable>
            </View></View>
          );
        })}
      </View>

      {day >= today ? (adding ? (
        <Card radius={16} pad="pad16" gap={16}>
          <Row gap={8}><LockIcon /><T style={type.eyebrow}>Busy time · only you see this</T></Row>
          <Labeled label="What is it?"><Input maxLength={60} placeholder="e.g. Chem midterm" value={busyForm.title} onChangeText={v => setBusyForm({ ...busyForm, title: v })} /></Labeled>
          <Row gap={10}>
            <Labeled label="From" style={{ flex: 1 }}><DateTimeField mode="time" label="From" value={busyForm.start} onChange={v => setBusyForm({ ...busyForm, start: v })} /></Labeled>
            <Labeled label="Until" style={{ flex: 1 }}><DateTimeField mode="time" label="Until" value={busyForm.end} onChange={v => setBusyForm({ ...busyForm, end: v })} /></Labeled>
          </Row>
          <Row gap={10}>
            <Btn flex variant="primary" onPress={act(async () => { await store.api('/calendar/block', { date: day, ...busyForm }); setBusyForm({ title: '', start: '18:00', end: '21:00' }); setAdding(false); await store.refresh(); store.showToast('Busy time added. Your companion will plan around it.'); })}>Add busy time</Btn>
            <Btn flex onPress={() => setAdding(false)}>Cancel</Btn>
          </Row>
          <T style={type.meta}>Friends’ companions only learn that you’re busy, never what it is.</T>
        </Card>
      ) : <T accessibilityRole="button" onPress={() => setAdding(true)} style={[type.link, { alignSelf: 'flex-start' }]}>Add busy time</T>) : null}
      </>}
    </View>
  );
}

// ------------------------------------------------------------------------------------------------- month view

const monthName = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const shiftMonth = (m: string, n: number) => { const d = new Date(`${m}-15T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 7); };
/** Monday-first weeks covering the whole month: 4 to 6 rows. */
function monthGrid(m: string) {
  const first = `${m}-01`, start = monday(first);
  const dim = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).getUTCDate();
  const lead = Math.round((Date.parse(`${first}T12:00:00Z`) - Date.parse(`${start}T12:00:00Z`)) / 86400_000);
  return { start, days: Math.ceil((lead + dim) / 7) * 7 };
}

function MonthGrid({ month, grid, data, today, onDay }: { month: string; grid: { start: string; days: number }; data: Week | null; today: string; onDay: (d: string) => void }) {
  const { S } = useStore();
  const days = Array.from({ length: grid.days }, (_, i) => addDays(grid.start, i));
  const holds = (data?.holds || []).filter(h => h.kind !== 'habit');
  const on = (d: string) => ({ plans: holds.filter(h => dayOf(h.start) === d && h.kind === 'plan').length, proposed: holds.filter(h => dayOf(h.start) === d && h.kind === 'proposed').length, busy: (data?.events || []).filter(e => dayOf(e.start) === d).length });
  const list = holds.filter(h => dayOf(h.start).slice(0, 7) === month).sort((a, b) => a.start.localeCompare(b.start));
  const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
  return (
    <View style={{ gap: 14 }}>
      <View>
        <View style={{ flexDirection: 'row' }}>
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((w, i) => <T key={i} style={{ flex: 1, textAlign: 'center', fontSize: 12, color: colors.muted, ...font('body', 600) }}>{w}</T>)}
        </View>
        {Array.from({ length: grid.days / 7 }, (_, r) => (
          <View key={r} style={{ flexDirection: 'row', marginTop: 4 }}>
            {days.slice(r * 7, r * 7 + 7).map(d => {
              const inMonth = d.slice(0, 7) === month, isToday = d === today, m = on(d), dt = new Date(`${d}T12:00:00Z`);
              const parts = [m.plans && count(m.plans, 'plan'), m.proposed && count(m.proposed, 'invite or proposal', ), m.busy && 'busy'].filter(Boolean).join(', ');
              return (
                <Pressable key={d} accessibilityRole="button" accessibilityLabel={`${dt.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' })}${isToday ? ', today' : ''}${parts ? `: ${parts}` : ''}`} onPress={() => onDay(d)}
                  style={[{ flex: 1, height: 52, alignItems: 'center', paddingTop: 6, gap: 5, borderRadius: 12 }, isToday && { borderWidth: 2, borderColor: INK, backgroundColor: colors.purple }]}>
                  <T style={{ fontSize: 15, lineHeight: 18, ...font('body', isToday ? 800 : 700), color: inMonth ? INK : '#B5B1BE' }}>{dt.getUTCDate()}</T>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                    {m.plans ? <View style={{ width: 7, height: 7, borderRadius: 99, backgroundColor: INK }} /> : null}
                    {m.proposed ? <View style={{ width: 7, height: 7, borderRadius: 99, borderWidth: 1.5, borderColor: INK }} /> : null}
                    {m.busy ? <BusyMark /> : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
      <Row gap={14} wrap>
        {([['Plan', { backgroundColor: INK }], ['Invite or proposal', { borderWidth: 1.5, borderColor: INK }], ['Busy', null]] as const).map(([label, dot]) => (
          <Row key={label} gap={6}>{dot ? <View style={[{ width: 7, height: 7, borderRadius: 99 }, dot]} /> : <BusyMark />}<T style={{ fontSize: 12, color: colors.muted }}>{label}</T></Row>
        ))}
      </Row>

      <T accessibilityRole="header" style={type.eyebrow}>This month</T>
      {list.length ? list.map(h => {
        const dt = new Date(`${dayOf(h.start)}T12:00:00Z`), proposed = h.kind === 'proposed';
        return (
          <Pressable key={h.planId} accessibilityRole="button" accessibilityLabel={`${proposed ? (h.isHost ? 'Proposed' : 'Invite') : 'Plan'}: ${h.title}, ${dt.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' })}, ${clock(h.start)}`}
            onPress={() => { const p = S?.plans.find(x => x.id === h.planId); if (p) goPlan(p.id, planRoute(p)); }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 2, borderStyle: proposed ? 'dashed' : 'solid', borderColor: INK, borderRadius: 14, backgroundColor: proposed ? colors.lav1 : colors.lav2, paddingVertical: 10, paddingHorizontal: 12 }}>
            <View style={{ width: 40, alignItems: 'center' }}>
              <T style={{ ...font('body', 800), fontSize: 11, lineHeight: 14, letterSpacing: 0.44, color: '#4A4558' }}>{dt.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }).toUpperCase()}</T>
              <T style={{ ...font('body', 800), fontSize: 20, lineHeight: 24 }}>{dt.getUTCDate()}</T>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <T style={{ ...font('body', 800), fontSize: 11, lineHeight: 14, letterSpacing: 0.44, color: '#4A4558' }}>{proposed ? (h.isHost ? 'PROPOSED' : 'INVITE') : 'PLAN'}</T>
              <T numberOfLines={1} style={{ ...font('body', 700), fontSize: 15, lineHeight: 19 }}>{h.title}</T>
              <T numberOfLines={1} style={{ fontSize: 12, lineHeight: 16, color: '#4A4558' }}>{range(h.start, h.end)}{h.others.length ? ` · + ${h.others.join(', ')}` : ''}</T>
            </View>
          </Pressable>
        );
      }) : <T style={type.meta}>{data ? 'Nothing planned this month yet.' : 'Loading…'}</T>}
    </View>
  );
}
