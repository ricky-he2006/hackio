/** Actions shared by several screens, ported from the click/submit handlers in public/app.js. */
import * as Location from 'expo-location';
import { Alert, Platform } from 'react-native';
import { names, group, canPlan } from '@/lib/format';
import { go, goThread, openPlan, replace, tab } from '@/nav';
import { unregisterPush } from '@/lib/push';
import { store } from '@/store';

/** Where the phone is. Asks iOS every time rather than remembering a "no", so turning location on in Settings works
 *  without restarting. 'denied' means not allowed; 'fallback' means allowed, but the phone couldn't find itself. */
export async function ensureLocation({ fresh = false } = {}) {
  if (store.ui.location && !fresh) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') { store.ui.location = null; store.ui.locationStatus = 'denied'; return; }
    // Indoors or with a weak signal the first fix can hang, so give up after a while and use the last known one.
    const giveUp = new Promise<null>(done => { timer = setTimeout(() => done(null), 8000); });
    const pos = await Promise.race([Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }).catch(() => null), giveUp]) ?? await Location.getLastKnownPositionAsync();
    store.ui.location = pos ? { lat: pos.coords.latitude, lon: pos.coords.longitude } : null;
    store.ui.locationStatus = pos ? 'live' : 'fallback';
  } catch { store.ui.location = null; store.ui.locationStatus = 'fallback'; }
  finally { clearTimeout(timer); }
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
  const friends = m.friends.filter(canPlan).map(f => f.id);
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

export async function logOut() {
  try { await unregisterPush(); await store.api('/logout', {}); } finally { await store.logoutLocal(); }
}
/** The button sits in reach on the You page, so ask first. */
export function confirmLogOut(then: () => void) {
  if (Platform.OS === 'web') { if (globalThis.confirm?.('Log out of Disco?')) then(); return; }
  Alert.alert('Log out of Disco?', 'You can sign back in any time.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Log out', style: 'destructive', onPress: then }]);
}
