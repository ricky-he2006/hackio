/** Push notifications: the server decides what to send and when (quiet hours, the daily cap, back-off); the phone
 *  registers its Expo token, shows what arrives, and opens the right screen when one is tapped. Permission is asked
 *  only when the person turns pushes on in Settings, never at launch. */
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { go, openPlan, tab } from '@/nav';
import { store } from '@/store';

Notifications.setNotificationHandler({
  // While the app is open, show it as a banner (no sound); the in-app list has it too.
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

let token: string | null = null;
const projectId = () => (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId;

export type PushStatus = 'on' | 'off' | 'blocked' | 'unavailable';
/** Whether this phone can receive pushes: needs a signed build (push entitlement) and an EAS project id. */
export const pushAvailable = () => Platform.OS === 'ios' && !!(Constants.expoConfig?.extra as { push?: boolean } | undefined)?.push && !!projectId();

export async function pushStatus(): Promise<PushStatus> {
  if (!pushAvailable()) return 'unavailable';
  const p = await Notifications.getPermissionsAsync();
  return p.granted ? 'on' : p.canAskAgain ? 'off' : 'blocked';
}

/** Registers this device with the server. `ask` shows the iOS prompt if it hasn't been answered yet. */
export async function registerPush(ask = false): Promise<PushStatus> {
  if (!pushAvailable()) return 'unavailable';
  let p = await Notifications.getPermissionsAsync();
  if (!p.granted && ask && p.canAskAgain) p = await Notifications.requestPermissionsAsync();
  if (!p.granted) return p.canAskAgain ? 'off' : 'blocked';
  token = (await Notifications.getExpoPushTokenAsync({ projectId: projectId() })).data;
  await store.api('/notify/register', { token, platform: Platform.OS });
  return 'on';
}
/** On sign-out and account deletion: this phone stops getting that person's pushes. */
export async function unregisterPush() {
  if (token) await store.api('/notify/unregister', { token }).catch(() => {});
  token = null;
}

/** Where a notification (push or in-app) leads. */
export function openHref(href: string | null | undefined) {
  const S = store.snap.S;
  if (!href) return;
  if (href.startsWith('plan:')) { if (S) openPlan(S.plans, href.slice(5)); }
  else if (href.startsWith('place:')) go(`/place/${encodeURIComponent(href.slice(6))}`);
  else if (href.startsWith('opportunity:')) tab('chat');
  else if (href === 'plans') tab('adventures');
  else if (href === 'habits') { store.ui.ptab = 'habits'; tab('you'); }
  else if (href === 'friends') go('/friends');
  else if (href === 'feed') tab('feed');
}

/** A tapped push: tell the server (that's what back-off learns from), then open it. */
export function handleTap(r: Notifications.NotificationResponse) {
  const data = (r.notification.request.content.data || {}) as { id?: string; href?: string };
  if (data.id) void store.api('/notify/opened', { id: data.id }).catch(() => {});
  openHref(data.href);
}
export function listenForTaps() {
  if (Platform.OS === 'web') return () => {}; // the web preview has no notification taps
  const last = Notifications.getLastNotificationResponse();
  if (last) handleTap(last);
  const sub = Notifications.addNotificationResponseReceivedListener(handleTap);
  return () => sub.remove();
}
