/** Actions shared by several screens, ported from the click/submit handlers in public/app.js. */
import * as Location from 'expo-location';
import { names, group, MAIN_IDS } from '@/lib/format';
import { go, goThread, openPlan, replace, tab } from '@/nav';
import { store } from '@/store';

export async function ensureLocation() {
  if (store.ui.location || store.ui.locationStatus === 'denied') return;
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') { store.ui.locationStatus = 'denied'; return; }
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    store.ui.location = { lat: pos.coords.latitude, lon: pos.coords.longitude };
    store.ui.locationStatus = 'live';
  } catch { store.ui.location = null; store.ui.locationStatus = 'denied'; }
}

export async function sendChat(text: string, planId?: string) {
  if (!planId && /\bnear me\b/i.test(text)) await ensureLocation();
  store.setPending(true);
  let opened: string | undefined;
  try {
    const result = await store.api<{ thread?: string }>('/chat', { text, planId });
    delete store.drafts.message;
    await store.refresh();
    opened = result.thread;
  } finally { store.setPending(false); }
  if (opened) goThread(opened); // the message started an adventure: continue in its own chat
}

export function openCrew({ friends = [], placeId = null, placeName = null, query = 'restaurants', draft = {} }: { friends?: string[]; placeId?: string | null; placeName?: string | null; query?: string; draft?: Record<string, any> } = {}) {
  store.ui.crew = { open: true, friends: new Set(friends), placeId, placeName, query, draft, messages: [{ role: 'agent', text: 'What would make this a good outing? Tell me the food, day, time, and spending limit you have in mind, then pick your crew.' }], busy: false };
  delete store.drafts['adventure-message'];
  go('/adventure-draft');
}

export async function startCrew() {
  const c = store.ui.crew, S = store.get().S;
  const friends = [...c.friends];
  if (!friends.length) { store.showToast('Pick at least one friend.'); return; }
  if (!c.open || c.busy || !S) return;
  c.open = false; store.bump();
  let created = false;
  const transcript = (c.messages || []).slice(-20).map(m => ({ role: m.role, text: String(m.text).slice(0, 500) }));
  try {
    const result = await store.api<{ planId?: string }>('/plans', { date: S.defaultDate, time: '19:00', allowance: 24, title: c.placeName ? `Dinner at ${c.placeName}` : 'Dinner with the crew', ...c.draft, friends, placeId: c.placeId || undefined, query: c.query, transcript });
    created = true;
    store.ui.crew = { open: false, friends: new Set() };
    await store.refresh();
    tab('chat');
    if (result?.planId) goThread(result.planId);
  } catch (error: any) {
    store.showToast(error.message);
    if (!created) c.open = true;
    store.bump();
  }
}

export async function createPlan(body: Record<string, unknown>, replaceCurrent = false) {
  const { planId } = await store.api<{ planId: string }>('/plans', body);
  await store.refresh();
  (replaceCurrent ? replace : go)(`/plan/${encodeURIComponent(planId)}/working`);
}

export async function planMatch(placeId: string) {
  const S = store.get().S; if (!S) return;
  const m = S.matches.find(x => x.place.id === placeId); if (!m) return;
  const friends = m.friends.filter(f => MAIN_IDS.includes(f.id)).map(f => f.id);
  const eat = group(m.place) === 'Eat & Drink';
  await createPlan({ title: `${m.place.name} with ${names(m.friends.filter(f => friends.includes(f.id)).map(f => f.name.split(' ')[0]))}`, friends, placeId: eat ? placeId : undefined, activityId: eat ? undefined : placeId, date: m.window?.date || S.defaultDate, time: m.window?.time || '19:00', allowance: 24, query: eat ? m.place.name : 'restaurants' });
}

export async function toggleSave(placeId: string) {
  const result = await store.api<{ saved: boolean }>('/save', { placeId });
  store.showToast(result.saved ? 'Added to Want to try. Your friends can see it.' : 'Removed from Want to try.');
  await store.refresh();
}

export async function proactiveRespond(id: string, response: string) {
  await store.api('/proactive/respond', { opportunityId: id, response });
  await store.refresh();
  store.showToast(response === 'accepted' ? 'I’ll ask the other agents privately.' : 'Got it. I won’t push this suggestion.');
}
export async function proactiveStart(id: string) {
  const plan = await store.api<{ planId: string }>('/proactive/start', { opportunityId: id });
  await store.refresh();
  openPlan(store.get().S?.plans || [], plan.planId);
}

export function markRead(keys: string[]) {
  for (const k of keys) store.ui.readNotifications.add(k);
  store.bump();
}
