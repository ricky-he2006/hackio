/** Remove friend, block, and report: native action sheets and confirmations, then the API. The server enforces the
 *  rules (you can only report what you can see; blocks end friendships both ways); this file only asks. */
import { ActionSheetIOS, Alert, Platform } from 'react-native';
import type { User } from '@/api/types';
import { back } from '@/nav';
import { store } from '@/store';

export interface SheetAction { label: string; destructive?: boolean; run: () => void | Promise<void> }

/** iOS action sheet; Android alert; the web preview falls back to a numbered prompt (development only). */
export function chooseAction(title: string, actions: SheetAction[], message?: string) {
  const runSafely = (a?: SheetAction) => { if (a) Promise.resolve(a.run()).catch((e: any) => store.showToast(e?.message || 'Please try again.')); };
  if (Platform.OS === 'ios') {
    ActionSheetIOS.showActionSheetWithOptions({
      title, message, options: [...actions.map(a => a.label), 'Cancel'], cancelButtonIndex: actions.length,
      destructiveButtonIndex: actions.map((a, i) => a.destructive ? i : -1).filter(i => i >= 0),
    }, i => runSafely(actions[i]));
  } else if (Platform.OS === 'web') {
    const pick = globalThis.prompt?.(`${title}\n${actions.map((a, i) => `${i + 1}. ${a.label}`).join('\n')}`);
    runSafely(actions[Number(pick) - 1]);
  } else {
    Alert.alert(title, message, [...actions.map(a => ({ text: a.label, style: a.destructive ? 'destructive' as const : 'default' as const, onPress: () => runSafely(a) })), { text: 'Cancel', style: 'cancel' }]);
  }
}

function confirm(title: string, message: string, action: string, run: () => Promise<void>) {
  if (Platform.OS === 'web') { if (globalThis.confirm?.(`${title}\n\n${message}`)) void run().catch((e: any) => store.showToast(e.message)); return; }
  Alert.alert(title, message, [{ text: 'Cancel', style: 'cancel' }, { text: action, style: 'destructive', onPress: () => { void run().catch((e: any) => store.showToast(e.message)); } }]);
}

const first = (u: User) => u.name.split(' ')[0];

export function removeFriend(u: User) {
  confirm(`Remove ${first(u)}?`, `You’ll stop seeing each other’s takes and saves. Plans you already share stay as they are.`, 'Remove', async () => {
    const r = await store.api<{ message: string }>('/friends/remove', { userId: u.id });
    store.showToast(r.message); await store.refresh(); back();
  });
}

export function block(u: User) {
  confirm(`Block ${first(u)}?`, `They won’t be able to find you, invite you, or see your takes, and you’ll stop being friends. They won’t be told. You can unblock them in Settings.`, 'Block', async () => {
    const r = await store.api<{ message: string }>('/block', { userId: u.id });
    store.showToast(r.message); await store.refresh(); back();
  });
}

export async function unblock(u: User) {
  const r = await store.api<{ message: string }>('/unblock', { userId: u.id });
  store.showToast(r.message); await store.refresh();
}

export type ReportTarget = 'take' | 'photo' | 'comment' | 'username' | 'companion_name';
const REASONS = ['Spam or scam', 'Harassment or hate', 'Inappropriate or sexual content', 'Something else'];

export function report(targetType: ReportTarget, targetId: string, what: string) {
  chooseAction(`Report ${what}`, REASONS.map(reason => ({
    label: reason,
    run: async () => { const r = await store.api<{ message: string }>('/report', { targetType, targetId, reason }); store.showToast(r.message); },
  })), 'Reports go to the Disco team. The person isn’t told who reported them.');
}

/** "More" on a friend's profile. */
export function friendActions(u: User) {
  chooseAction(u.name, [
    { label: `Report ${first(u)}’s name`, run: () => report('username', u.id, 'name') },
    ...(u.companion ? [{ label: `Report the name ${u.companion.name}`, run: () => report('companion_name', u.id, 'companion name') }] : []),
    { label: 'Remove friend', destructive: true, run: () => removeFriend(u) },
    { label: 'Block', destructive: true, run: () => block(u) },
  ]);
}
