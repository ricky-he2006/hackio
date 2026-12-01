import { randomBytes } from 'node:crypto';
import type { ProactiveSettings, PublicUser, User } from './types.ts';

export const uid = () => randomBytes(10).toString('hex');
/** Overnight quiet hours by default; habit reminders are opt-in. */
export const notifyDefaults = () => ({ enabled: true, digestTime: '18:00', quietStart: '22:00', quietEnd: '08:00', todayReminders: true, habitReminders: false, habitTime: '19:00' });
export const proactiveDefaults = (): ProactiveSettings => ({
  enabled: false,
  shareSavedPlaces: false,
  allowedFriends: [],
  notificationFrequency: 'daily',
  quietHours: { start: '22:00', end: '08:00' },
  useAvailability: false,
  useBudget: false,
  dismissed: [],
});
// avatar is a versioned URL, so a new upload changes it and clients can cache each version forever.
// Includes the companion: callers sending a person to someone who isn't their friend (suggestions, requests, invite
// previews) use strangerUser instead, since companions and items are friends-only.
export const publicUser = (u: User): PublicUser => ({
  id: u.id, name: u.name, area: u.area, color: u.color, fictional: u.fictional,
  avatar: u.avatarVersion ? `/api/avatar?id=${encodeURIComponent(u.id)}&v=${u.avatarVersion}` : null,
  companion: u.companion ? { ...u.companion } : null,
});
/** A person as a non-friend sees them: name and photo only. */
export const strangerUser = (u: User): PublicUser => ({ ...publicUser(u), companion: null });
/** People who can sign in and be planned with. Seeded demo people are fictional: they vouch for places but have no agent. */
export const isLive = (u: User | undefined) => !!u && !u.fictional;
export const firstName = (u: User) => u.name.split(' ')[0];

export class AppError extends Error {
  status: number;
  constructor(message: string, status = 400) { super(message); this.status = status; }
}
export function assert(condition: unknown, message: string, status = 400): asserts condition {
  if (!condition) throw new AppError(message, status);
}
export const clean = (value: unknown, max = 2000) => String(value ?? '').trim().slice(0, max);
