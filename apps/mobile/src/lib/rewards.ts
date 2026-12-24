/** Habits and rewards: the server computes everything (coins, streaks, bars, achievements); the app shows it. */
import { store } from '@/store';

export interface Bar { progress: number; size: number; filled: number; blocks: number }
export interface Habit { id: string; name: string; target: number; period: 'week' | 'month'; shared: boolean; isOwner: boolean; with: { id: string; name: string }[]; streak: number; done: number; today: 'done' | 'skip' | null }
export interface Offer { id: string; bar: 'week' | 'month'; options: { itemId: string; why: string }[] }
export interface Achievement { id: string; name: string; description: string; itemId: string | null; coins: number; paired: boolean; progress: number; count: number; earned: boolean; detail: string | null }
export interface Rewards { today: string; balance: number; bars: { week: Bar; month: Bar }; habits: Habit[]; offers: Offer[]; achievements: Achievement[]; shop: { id: string; owned: boolean }[] }
export interface CheckinResult { coins: number; streak: number; bars: { week: Bar; month: Bar }; offers: string[]; achievements: { id: string; name: string; itemId: string | null }[]; balance: number }

/** Habits, coins and the shop wait until someone has made a plan, so a new person learns one thing at a time.
 *  Anyone already using them (a habit, a coin, a reward to pick) keeps them. */
export const habitsUnlocked = (plans: { state: string }[], rw: Pick<Rewards, 'balance' | 'habits' | 'offers'> | null) =>
  plans.some(p => p.state === 'confirmed' || p.state === 'booked') || !!rw && (rw.balance > 0 || rw.habits.length > 0 || rw.offers.length > 0);

export const loadRewards = () => store.api<Rewards>('/rewards');
export const goal = (h: Habit) => `${h.target}x a ${h.period}`;

/** The last check-in, for the CheckIn sheet (kept on the store's UI state between screens). */
let last: { habit: Habit; result: CheckinResult } | null = null;
export const lastCheckin = () => last;
export async function checkIn(habit: Habit) {
  const result = await store.api<CheckinResult>('/habits/checkin', { habitId: habit.id, kind: 'done' });
  last = { habit, result };
  return result;
}
export const skip = (habit: Habit) => store.api('/habits/checkin', { habitId: habit.id, kind: 'skip' });
