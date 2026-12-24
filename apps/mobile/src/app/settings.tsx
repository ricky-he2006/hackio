/** Settings: your name, private agent context, proactive planning, notifications, calendars, blocked people, account. */
import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { sendChat } from '@/actions';
import { CheckRowInput, Content, DateTimeField, Input, Labeled, Screen, Select, TextArea, Titlebar, TogglePill } from '@/components/chrome';
import { ChevronIcon, LockIcon } from '@/components/icons';
import { Av, Btn, Card, Pill, Row, T } from '@/components/ui';
import { unblock } from '@/lib/safety';
import * as WebBrowser from 'expo-web-browser';
import { useFocusEffect } from 'expo-router';
import { appleEnabled, appleSupported, disableApple, enableApple } from '@/lib/appleCalendar';
import { pushStatus, registerPush, type PushStatus } from '@/lib/push';
import { cap, colorOf, firstRaw } from '@/lib/format';
import { back, go, tab } from '@/nav';
import { useStore, useAction, store } from '@/store';
import { font, type } from '@/theme';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

type CalStatus = { connections: { provider: 'google' | 'apple'; status: string; lastSyncedAt: string | null; error: string | null }[]; googleConfigured: boolean; holdExpiryHours: number };
const EXPIRY: [string, string][] = [['12', '12 hours'], ['24', '1 day'], ['48', '2 days'], ['72', '3 days'], ['168', '1 week']];

/** Calendars: Google (server OAuth, events + free/busy only), Apple (on the phone), and when unanswered holds expire. */
function CalendarsCard() {
  const act = useAction();
  const [st, setSt] = useState<CalStatus | null>(null);
  const [apple, setApple] = useState(false);
  const load = useCallback(() => { store.api<CalStatus>('/calendar/status').then(setSt).catch(() => {}); appleEnabled().then(setApple); }, []);
  useFocusEffect(load);
  const google = st?.connections.find(c => c.provider === 'google');
  const connectGoogle = act(async () => {
    const { url } = await store.api<{ url: string }>('/calendar/google/start', {});
    const r = await WebBrowser.openAuthSessionAsync(url, 'disco://adventures');
    if (r.type === 'success') store.showToast(new URL(r.url).searchParams.get('google') === 'connected' ? 'Google Calendar connected.' : 'Google Calendar didn’t connect.');
    load(); await store.refresh();
  });
  return (
    <Card pad="pad" gap={12}>
      <T style={type.eyebrow}>Calendars</T>
      <T style={type.meta}>Your companion plans around busy times and adds tentative holds you approve. Friends’ companions only see when you’re busy, never what.</T>
      <Row gap={10}>
        <View style={{ flex: 1 }}>
          <T style={[type.body15, font('body', 700)]}>Google Calendar</T>
          <T style={type.meta12}>{google ? (google.error ? google.error : google.lastSyncedAt ? 'Connected · synced' : 'Connected') : st && !st.googleConfigured ? 'Needs setup on the server' : 'Events and free/busy only'}</T>
        </View>
        {google ? <Pill onPress={act(async () => { await store.api('/calendar/disconnect', { provider: 'google' }); load(); store.showToast('Google Calendar disconnected. Disco’s holds were removed from it.'); })}>Disconnect</Pill>
          : <Pill variant="primary" disabled={!st?.googleConfigured} onPress={connectGoogle}>Connect</Pill>}
      </Row>
      {appleSupported ? (
        <Row gap={10}>
          <View style={{ flex: 1 }}>
            <T style={[type.body15, font('body', 700)]}>Apple Calendar</T>
            <T style={type.meta12}>{apple ? 'On · holds go in a “Disco” calendar' : 'Titles stay on your phone'}</T>
          </View>
          {apple ? <Pill onPress={act(async () => { await disableApple(); load(); store.showToast('Apple Calendar turned off. The Disco calendar was removed.'); })}>Turn off</Pill>
            : <Pill variant="primary" onPress={act(async () => { if (await enableApple()) { load(); store.showToast('Apple Calendar on.'); } else store.showToast('Calendar access is off. Turn it on in iOS Settings.'); })}>Turn on</Pill>}
        </Row>
      ) : null}
      <Labeled label="Unanswered holds expire after">
        <Select label="Unanswered holds expire after" value={String(st?.holdExpiryHours ?? 48)} options={EXPIRY}
          onChange={v => { void act(async () => { await store.api('/settings', { holdExpiryHours: Number(v) }); load(); store.showToast('Saved.'); })(); }} />
      </Labeled>
    </Card>
  );
}

type Notify = { enabled: boolean; digestTime: string; quietStart: string; quietEnd: string; todayReminders: boolean; habitReminders: boolean; habitTime: string };
const DEVICE: Record<PushStatus, string> = {
  on: 'On for this phone',
  off: 'Not allowed on this phone yet',
  blocked: 'Turned off in iOS Settings for Disco',
  unavailable: 'This build can’t receive pushes (needs a signed build). Settings still apply.',
};

/** Pushes: the server holds them for quiet hours, sends at most two a day from your companion, and backs off from
 *  kinds you ignore. Rewards are never pushed. */
function NotificationsCard() {
  const act = useAction();
  const [n, setN] = useState<Notify | null>(null);
  const [device, setDevice] = useState<PushStatus | null>(null);
  useFocusEffect(useCallback(() => { store.api<{ settings: Notify }>('/notify').then(r => setN(r.settings)).catch(() => {}); pushStatus().then(setDevice).catch(() => setDevice('unavailable')); }, []));
  if (!n) return null;
  const save = (patch: Partial<Notify>) => { const next = { ...n, ...patch }; setN(next); void act(async () => { setN(await store.api<Notify>('/notify/settings', patch)); })(); };
  return (
    <Card radius={16} pad="pad16" sh={4} gap={14}>
      <T style={type.eyebrow}>Notifications</T>
      <Row gap={10}>
        <T style={[type.meta, { flex: 1 }]}>{device ? DEVICE[device] : ' '}</T>
        {device === 'off' ? <Pill variant="primary" onPress={act(async () => setDevice(await registerPush(true)))}>Allow</Pill> : null}
      </Row>
      <CheckRowInput on={n.enabled} onPress={() => save({ enabled: !n.enabled })} title="Push notifications" detail="Invitations and cancellations from friends arrive right away. Everything else waits for your digest." />
      {n.enabled ? (
        <>
          <Labeled label="Daily digest at"><DateTimeField mode="time" label="Daily digest at" value={n.digestTime} onChange={v => save({ digestTime: v })} /></Labeled>
          <Row gap={10}>
            <Labeled label="Quiet from" style={{ flex: 1 }}><DateTimeField mode="time" label="Quiet from" value={n.quietStart} onChange={v => save({ quietStart: v })} /></Labeled>
            <Labeled label="Until" style={{ flex: 1 }}><DateTimeField mode="time" label="Quiet until" value={n.quietEnd} onChange={v => save({ quietEnd: v })} /></Labeled>
          </Row>
          <CheckRowInput on={n.todayReminders} onPress={() => save({ todayReminders: !n.todayReminders })} title="Plans happening today" detail="A reminder a few hours before." />
          <CheckRowInput on={n.habitReminders} onPress={() => save({ habitReminders: !n.habitReminders })} title="Habit reminders" detail="Only when a habit still has room this week. Off unless you turn it on." />
          {n.habitReminders ? <Labeled label="Habit reminder at"><DateTimeField mode="time" label="Habit reminder at" value={n.habitTime} onChange={v => save({ habitTime: v })} /></Labeled> : null}
        </>
      ) : null}
      <T style={type.meta}>At most two a day from your companion. If you keep ignoring one kind, it comes less often. Rewards show up in the app, never as a push.</T>
    </Card>
  );
}

function NameCard() {
  const { S } = useStore();
  const act = useAction();
  const [name, setName] = useState(S!.me.name);
  const changed = name.trim() !== S!.me.name;
  return (
    <Card pad="pad" gap={10}>
      <Labeled label="Your name"><Input value={name} onChangeText={setName} maxLength={40} autoCapitalize="words" /></Labeled>
      {changed ? <Btn onPress={act(async () => { await store.api('/name', { name }); await store.refresh(); store.showToast('Name saved.'); })}>Save name</Btn> : null}
      <T style={type.meta}>Friends see this on plans, takes, and invites.</T>
    </Card>
  );
}

export default function SettingsScreen() {
  const { S } = useStore();
  const act = useAction();
  const p = S!.me.private, pro = S!.proactive?.settings || {};
  const [f, setF] = useState({ budget: String(p.budget), start: p.start, end: p.end, days: new Set(p.days), dietary: p.dietary, interests: p.interests, preferences: p.preferences, energy: p.energy });
  const [g, setG] = useState({ enabled: !!pro.enabled, shareSavedPlaces: !!pro.shareSavedPlaces, allowedFriends: new Set(pro.allowedFriends || []), notificationFrequency: pro.notificationFrequency || 'daily' });
  if (!S) return null;
  const toggle = <K extends string>(set: Set<K>, v: K) => { const n = new Set(set); if (n.has(v)) n.delete(v); else n.add(v); return n; };
  return (
    <Screen>
      <Titlebar title="Settings" size="t30" />
      <Content gap={16}>
        <NameCard />
        <Card radius={16} pad="pad16" sh={4} gap={16}>
          <Row gap={8}><LockIcon /><T style={type.eyebrow}>Only you and your agent</T></Row>
          <Labeled label="Usual budget per outing ($)"><Input keyboardType="number-pad" value={f.budget} onChangeText={v => setF({ ...f, budget: v })} /></Labeled>
          <Row gap={10}>
            <Labeled label="Free from" style={{ flex: 1 }}><DateTimeField mode="time" label="Free from" value={f.start} onChange={v => setF({ ...f, start: v })} /></Labeled>
            <Labeled label="Until" style={{ flex: 1 }}><DateTimeField mode="time" label="Until" value={f.end} onChange={v => setF({ ...f, end: v })} /></Labeled>
          </Row>
          <View>
            <T style={[type.eyebrow, { marginBottom: 8 }]}>Days you’re usually free</T>
            <Row wrap gap={8}>{DAYS.map(d => <TogglePill key={d} plain label={d} on={f.days.has(d)} onPress={() => setF({ ...f, days: toggle(f.days, d) })}>{d.slice(0, 3)}</TogglePill>)}</Row>
          </View>
          <Labeled label="Food needs"><Input value={f.dietary} onChangeText={v => setF({ ...f, dietary: v })} placeholder="e.g. vegetarian, or vegetarian preferred" /></Labeled>
          <Labeled label="Things you love"><Input value={f.interests} onChangeText={v => setF({ ...f, interests: v })} placeholder="Coffee, ramen, live music" /></Labeled>
          <Labeled label="Anything else"><TextArea style={{ height: 70 }} value={f.preferences} onChangeText={v => setF({ ...f, preferences: v })} /></Labeled>
          <Labeled label="Social energy"><Select label="Social energy" value={f.energy} options={['low', 'medium', 'high'].map(e => [e, e] as [string, string])} onChange={v => setF({ ...f, energy: v })} /></Labeled>
          <Btn variant="primary" size="lg" onPress={act(async () => {
            await store.api('/settings', { budget: Number(f.budget), start: f.start, end: f.end, days: [...f.days], dietary: f.dietary, interests: f.interests, preferences: f.preferences, energy: f.energy });
            await store.refresh(); back(); store.showToast('Private settings saved.');
          })}>Save private settings</Btn>
          <T style={type.meta}>Your agent shares conclusions like “free after 8:30”, never these values.</T>
        </Card>
        <Card radius={16} pad="pad16" sh={4} gap={16}>
          <T style={type.eyebrow}>Proactive planning</T>
          <CheckRowInput on={g.enabled} onPress={() => setG({ ...g, enabled: !g.enabled })} title="Suggest group outings" detail="Let your agent notice low-pressure opportunities." />
          <CheckRowInput on={g.shareSavedPlaces} onPress={() => setG({ ...g, shareSavedPlaces: !g.shareSavedPlaces })} title="Share saved-place interest" detail="Only with friends who also opt in. Other people’s private saves stay hidden." />
          <View style={{ gap: 8 }}>
            <T style={type.eyebrow}>Friends who may be included</T>
            <Row wrap gap={8}>{S.friends.map(fr => <TogglePill key={fr.id} plain label={fr.name} on={g.allowedFriends.has(fr.id)} onPress={() => setG({ ...g, allowedFriends: toggle(g.allowedFriends, fr.id) })}>{firstRaw(fr)}</TogglePill>)}</Row>
            <T style={type.meta}>Leave all unchecked to allow any friend who has also opted in.</T>
          </View>
          <Labeled label="Suggestion frequency"><Select label="Suggestion frequency" value={g.notificationFrequency} options={['daily', 'often', 'never'].map(x => [x, cap(x)] as [string, string])} onChange={v => setG({ ...g, notificationFrequency: v })} /></Labeled>
          <T style={type.meta}>Suggestions respect quiet hours and never become invitations without approval.</T>
          <Btn size="lg" onPress={act(async () => {
            await store.api('/proactive/settings', { enabled: g.enabled, shareSavedPlaces: g.shareSavedPlaces, allowedFriends: [...g.allowedFriends], notificationFrequency: g.notificationFrequency });
            await store.refresh(); store.showToast('Proactive planning settings saved.');
          })}>Save proactive settings</Btn>
        </Card>
        <Card pad="pad" row gap={10} onPress={act(async () => { tab('chat'); await sendChat('What do you remember about me?'); })}>
          <T style={[type.body15, font('body', 700), { flex: 1 }]}>What does my agent remember?</T><ChevronIcon />
        </Card>
        {Object.keys(S.me.temporary || {}).length ? (
          <Card pad="pad" gap={8}>
            <T style={type.body14}>Some preferences from chat apply to this conversation only.</T>
            <Pill onPress={act(async () => { await store.api('/temporary/clear', {}); await store.refresh(); store.showToast('Cleared.'); })}>Clear them</Pill>
          </Card>
        ) : null}
        <NotificationsCard />
        <CalendarsCard />
        <Card pad="pad" row gap={10} onPress={() => go('/taste-sources')} accessibilityLabel="Connections: Letterboxd, Pinterest and more">
          <View style={{ flex: 1 }}>
            <T style={[type.body15, font('body', 700)]}>Connections</T>
            <T style={type.meta12}>Letterboxd, Pinterest and more</T>
          </View>
          <ChevronIcon />
        </Card>
        {S.blocked?.length ? (
          <Card pad="pad" gap={10}>
            <T style={type.eyebrow}>Blocked</T>
            <T style={type.meta}>They can’t find you, invite you, or see your takes. They weren’t told.</T>
            {S.blocked.map(u => (
              <Row key={u.id} gap={10}>
                <Av user={u} size={32} bg={colorOf(u)} />
                <T style={[type.body15, font('body', 700), { flex: 1 }]}>{u.name}</T>
                <Pill onPress={act(() => unblock(u))} accessibilityLabel={`Unblock ${u.name}`}>Unblock</Pill>
              </Row>
            ))}
          </Card>
        ) : null}
        <Row between>
          <T style={type.meta}>{S.provider.provider === 'local' ? 'Local demo agents (not an LLM)' : `Agent: ${S.provider.provider}`}</T>
        </Row>
        <Card pad="pad" row gap={10} onPress={() => go('/account-delete')} accessibilityLabel="Delete account">
          <T style={[type.body15, font('body', 700), { flex: 1 }]}>Delete account</T><ChevronIcon />
        </Card>
      </Content>
    </Screen>
  );
}
