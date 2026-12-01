/** Apple Calendar, on the phone: Disco's holds go in a dedicated "Disco" calendar ("Proposed: …" until everyone is in),
 *  and the phone sends the server busy *times* from your other calendars. Event titles never leave the device. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Calendar from 'expo-calendar/legacy';
import { Platform } from 'react-native';
import type { AppState, Plan } from '@/api/types';
import { store } from '@/store';

const FLAG = 'disco.appleCalendar', MAP = 'disco.appleCalendar.holds', CAL = 'disco.appleCalendar.id';
const TZ = 'America/New_York', DAY = 86400_000;
export interface LocalEvent { start: string; end: string; allDay: boolean; title: string | null }

export const appleSupported = Platform.OS === 'ios';
export async function appleEnabled() { if (!appleSupported) return false; try { return (await AsyncStorage.getItem(FLAG)) === '1'; } catch { return false; } }

/** A local date and time in New York as an instant (same rule as the server). */
export function instant(date: string, time: string) {
  const local = (ms: number) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms)).map(x => [x.type, x.value])); return Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00Z`); };
  const guess = Date.parse(`${date}T${time}:00Z`); let t = guess;
  for (let i = 0; i < 3; i++) { const drift = local(t) - guess; if (!drift) break; t -= drift; }
  return new Date(t);
}

async function discoCalendarId(create: boolean) {
  const saved = await AsyncStorage.getItem(CAL);
  const cals = await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT);
  const found = cals.find(c => c.id === saved) || cals.find(c => c.title === 'Disco' && c.allowsModifications);
  if (found) { await AsyncStorage.setItem(CAL, found.id); return found.id; }
  if (!create) return null;
  const def = await Calendar.getDefaultCalendarAsync();
  const id = await Calendar.createCalendarAsync({ title: 'Disco', color: '#B79CFF', entityType: Calendar.EntityTypes.EVENT, sourceId: def.source.id, source: def.source, name: 'Disco', ownerAccount: 'personal', accessLevel: Calendar.CalendarAccessLevel.OWNER });
  await AsyncStorage.setItem(CAL, id);
  return id;
}

/** Turn on: ask for access, make the Disco calendar, and sync. Returns false if access was refused. */
export async function enableApple() {
  const { status } = await Calendar.requestCalendarPermissionsAsync();
  if (status !== 'granted') return false;
  await AsyncStorage.setItem(FLAG, '1');
  await discoCalendarId(true);
  await syncApple(store.snap.S);
  return true;
}
/** Turn off: remove the Disco calendar (and its holds) and the busy times the server had. */
export async function disableApple() {
  await AsyncStorage.setItem(FLAG, '0');
  const id = await discoCalendarId(false).catch(() => null);
  if (id) await Calendar.deleteCalendarAsync(id).catch(() => {});
  await AsyncStorage.multiRemove([MAP, CAL]);
  await store.api('/calendar/disconnect', { provider: 'apple' });
}

async function otherCalendars() {
  const disco = await AsyncStorage.getItem(CAL);
  return (await Calendar.getCalendarsAsync(Calendar.EntityTypes.EVENT)).filter(c => c.id !== disco).map(c => c.id);
}
const busy = (e: Calendar.Event) => e.availability !== Calendar.Availability.FREE && e.status !== Calendar.EventStatus.CANCELED;

/** Your events for one day, with titles, read from the phone for your own calendar view. */
export async function appleDayEvents(day: string): Promise<LocalEvent[]> {
  const ids = await otherCalendars(); if (!ids.length) return [];
  const from = instant(day, '00:00'), to = new Date(from.getTime() + DAY);
  return (await Calendar.getEventsAsync(ids, from, to)).filter(busy).map(e => ({ start: new Date(e.startDate).toISOString(), end: new Date(e.endDate).toISOString(), allDay: !!e.allDay, title: e.title || null }));
}

/** The plans that belong on this person's calendar, and whether each is confirmed (same rule as Google holds). */
function holds(S: AppState) {
  // Host: a proposal waiting for them, or a plan they sent (their RSVP is set on approval). Invitee: sent to them and not declined.
  return S.plans.filter(p => p.state !== 'cancelled' && (p.isHost ? p.state === 'awaiting_approval' || !!p.myRsvp : !!p.myRsvp && p.myRsvp !== 'out' && !p.hasPendingChange))
    .map(p => ({ p, confirmed: ['confirmed', 'booked'].includes(p.state) }));
}
const details = (p: Plan, confirmed: boolean) => {
  const start = instant(p.option.date, p.option.time);
  return { title: confirmed ? p.title : `Proposed: ${p.title}`, startDate: start, endDate: new Date(start.getTime() + (p.option.activity ? 2 : 1) * 3600_000), timeZone: TZ,
    location: [p.option.place.name, p.option.place.address].filter(Boolean).join(', '), notes: confirmed ? 'Planned with Disco.' : 'A tentative hold from Disco. Approve or change it in the app.',
    availability: confirmed ? Calendar.Availability.BUSY : Calendar.Availability.TENTATIVE };
};

let running = false;
/** Keep the Disco calendar in step with your holds, then send your busy times (no titles). Safe to call often. */
export async function syncApple(S: AppState | null) {
  if (!S || running || !(await appleEnabled())) return;
  const perm = await Calendar.getCalendarPermissionsAsync(); if (perm.status !== 'granted') return;
  running = true;
  try {
    const cal = await discoCalendarId(true);
    const map: Record<string, { id: string; title: string; start: number }> = JSON.parse((await AsyncStorage.getItem(MAP)) || '{}');
    const want = new Map(holds(S).map(h => [h.p.id, h]));
    for (const [planId, ev] of Object.entries(map)) if (!want.has(planId)) { await Calendar.deleteEventAsync(ev.id).catch(() => {}); delete map[planId]; }
    for (const [planId, { p, confirmed }] of want) {
      const d = details(p, confirmed), have = map[planId];
      if (have && have.title === d.title && have.start === d.startDate.getTime()) continue;
      if (have) { try { await Calendar.updateEventAsync(have.id, d); map[planId] = { id: have.id, title: d.title, start: d.startDate.getTime() }; continue; } catch { /* deleted by the person: recreate */ } }
      map[planId] = { id: await Calendar.createEventAsync(cal!, d), title: d.title, start: d.startDate.getTime() };
    }
    await AsyncStorage.setItem(MAP, JSON.stringify(map));
    const ids = await otherCalendars();
    const now = Date.now(), events = ids.length ? await Calendar.getEventsAsync(ids, new Date(now - DAY), new Date(now + 60 * DAY)) : [];
    await store.api('/calendar/apple/busy', { events: events.filter(busy).slice(0, 2000).map(e => ({ id: e.id, start: new Date(e.startDate).toISOString(), end: new Date(e.endDate).toISOString(), allDay: !!e.allDay })) });
  } finally { running = false; }
}
