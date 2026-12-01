/** The rules for habits and rewards, as pure functions (the service feeds them rows; tests feed them fixtures). */

export const COINS = { checkin: 10, withFriend: 10, planCompleted: 40, planHost: 10, newPlace: 25, take: 5, takesPerDay: 5 } as const;
export const FREEZES_PER_MONTH = 2;
export type Period = 'week' | 'month';
export interface HabitRow { id: string; name: string; target: number; period: Period; createdAt: string }
export interface CheckinRow { habitId: string; day: string; kind: 'done' | 'skip' }

const addDays = (d: string, n: number) => { const t = new Date(`${d}T12:00:00Z`); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
/** Monday of that date's week, or the 1st of its month. */
export const periodStart = (day: string, period: Period) => period === 'month' ? `${day.slice(0, 7)}-01` : addDays(day, -((new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7));
const prevPeriod = (start: string, period: Period) => period === 'month' ? periodStart(addDays(start, -1), 'month') : addDays(start, -7);

/** Check-ins of this habit in the period containing `day`. */
export const doneInPeriod = (h: HabitRow, cs: CheckinRow[], day: string) => {
  const start = periodStart(day, h.period);
  const end = h.period === 'month' ? periodStart(addDays(`${start.slice(0, 7)}-28`, 7), 'month') : addDays(start, 7);
  return cs.filter(c => c.habitId === h.id && c.kind === 'done' && c.day >= start && c.day < end).length;
};

/** Streak: check-ins across the unbroken run of periods that met the target (the current period counts as it fills,
 *  and never breaks the run while it's still open). A missed period is covered by a freeze, up to FREEZES_PER_MONTH in
 *  each calendar month. Streaks are per habit; breaking one never touches the progress bars. */
export function streak(h: HabitRow, cs: CheckinRow[], today: string): { count: number; freezesUsed: number } {
  const mine = cs.filter(c => c.habitId === h.id && c.kind === 'done');
  const created = periodStart(h.createdAt.slice(0, 10), h.period);
  let start = periodStart(today, h.period), count = 0;
  const freezes = new Map<string, number>(), used = () => [...freezes.values()].reduce((a, b) => a + b, 0);
  // The open period: counts what's done, never breaks the run.
  count += doneInPeriod(h, mine, start);
  start = prevPeriod(start, h.period);
  for (let guard = 0; guard < 520 && start >= created; guard++, start = prevPeriod(start, h.period)) {
    const n = doneInPeriod(h, mine, start);
    if (n >= h.target) { count += n; continue; }
    const month = start.slice(0, 7), f = freezes.get(month) || 0;
    if (f < FREEZES_PER_MONTH) { freezes.set(month, f + 1); count += n; continue; }
    break;
  }
  // Trailing freezes before the first real check-in don't count as "used".
  return { count, freezesUsed: count ? Math.min(used(), FREEZES_PER_MONTH) : 0 };
}

/** Bars are sized to this person's habits: about a week's worth of targets (min 3), and a month's worth (~4.3 weeks). */
export function barSizes(habits: HabitRow[]) {
  const perWeek = habits.reduce((a, h) => a + (h.period === 'week' ? h.target : h.target / 4.33), 0);
  const week = Math.max(3, Math.min(30, Math.round(perWeek)));
  return { week, month: Math.max(10, Math.min(120, Math.round(perWeek * 4.33))) };
}
/** Filled blocks for a segmented bar (7 weekly, 30 monthly). Never shows full until it is full. */
export const segments = (progress: number, size: number, blocks: number) => progress >= size ? blocks : Math.min(blocks - 1, Math.floor((progress / Math.max(1, size)) * blocks));

/** Coins for one check-in: 10, half once past the habit's target for the period, +10 per friend along. */
export function checkinCoins(doneBefore: number, target: number, withFriends: number) {
  const base = doneBefore >= target ? COINS.checkin / 2 : COINS.checkin;
  return base + withFriends * COINS.withFriend;
}

/** Reward options: three unowned items, each with a reason drawn from the person's own habits and taste. */
const INTO: Record<string, RegExp> = {
  headphones: /music|guitar|concert|show|jazz|band|record|piano|sing|dj/i,
  cap: /outdoor|hik|park|run|climb|bik|sport|soccer|tennis/i,
  shades: /concert|festival|summer|beach|patio|sun|outdoor/i,
  beanie: /winter|ski|snow|cozy|cafe|café|coffee|read/i,
  jacket: /crew|friends|group/i,
};
export function rewardOptions(items: { id: string; name: string; kind: string; tier: string; rarity: string | null; art: { accessory?: string; background?: string } }[], owned: Set<string>, signals: string[], bar: Period, seed: number) {
  const pool = items.filter(i => !owned.has(i.id) && i.tier === 'shop' && (bar === 'month' ? i.rarity !== 'common' : i.rarity !== 'rare'));
  const reasonFor = (i: (typeof items)[number]) => {
    const art = i.art.accessory || i.art.background || '';
    const hit = signals.find(s => INTO[art]?.test(s));
    return hit ? `You’re into ${hit.toLowerCase()}` : bar === 'month' ? 'A monthly pick' : 'Something new';
  };
  const scored = pool.map((i, n) => ({ i, score: (signals.some(s => INTO[i.art.accessory || '']?.test(s)) ? 10 : 0) + ((n * 7 + seed) % 5) }))
    .sort((a, b) => b.score - a.score);
  // Variety first: one of each kind of accessory (or background) before any repeats, so it's never three caps.
  const kind = (i: (typeof items)[number]) => i.art.accessory || `bg:${i.art.background}`;
  const picked: typeof scored = [];
  for (const x of scored) if (picked.length < 3 && !picked.some(p => kind(p.i) === kind(x.i))) picked.push(x);
  for (const x of scored) if (picked.length < 3 && !picked.includes(x)) picked.push(x);
  return picked.map(({ i }) => ({ itemId: i.id, why: reasonFor(i) }));
}

export type Rule = { type: 'habit_sessions' | 'habit_kinds' | 'new_places' | 'plans_with_friend' | 'plan_size' | 'referral_plan' | 'streak'; count: number };
export interface Stats { maxHabitSessions: number; habitKinds: number; newPlaces: number; maxPlansWithOneFriend: { count: number; friendId: string | null }; largestPlan: number; referralPlans: string[]; bestStreak: number }
/** Progress toward a rule, 0..count. */
export function progress(rule: Rule, s: Stats) {
  const value = { habit_sessions: s.maxHabitSessions, habit_kinds: s.habitKinds, new_places: s.newPlaces, plans_with_friend: s.maxPlansWithOneFriend.count,
    plan_size: s.largestPlan, referral_plan: s.referralPlans.length, streak: s.bestStreak }[rule.type];
  return Math.min(rule.count, value);
}
