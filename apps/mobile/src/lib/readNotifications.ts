/** Which notifications this phone has already shown as read, kept per account so signing in as someone else on the same
 *  phone starts from their own list. Only the notification keys are stored, never their text. */
import AsyncStorage from '@react-native-async-storage/async-storage';

/** Oldest keys drop off past this, so the list can't grow forever. */
export const KEEP = 500;
const keyFor = (userId: string) => `disco.readNotifications.${userId}`;

export async function loadRead(userId: string): Promise<Set<string>> {
  try {
    const list: unknown = JSON.parse((await AsyncStorage.getItem(keyFor(userId))) || '[]');
    return new Set(Array.isArray(list) ? list.filter((k): k is string => typeof k === 'string') : []);
  } catch { return new Set(); } // Unreadable storage only means the badges show again.
}
export async function saveRead(userId: string, read: Set<string>) {
  try { await AsyncStorage.setItem(keyFor(userId), JSON.stringify([...read].slice(-KEEP))); } catch { /* kept for this session */ }
}
