/** Demo life on top of the seeded people: companions, habits with a few weeks of check-ins, starting coins, and plans.
 *  History is replayed through the real services with a moving clock, so coins, streaks, bars, reward offers and
 *  achievements are exactly what the app would have produced. Today is left unchecked, to tap in the app.
 *
 *  Ricky, Aditya and Arnav get all of this. Daniel stays fresh (no companion) so onboarding can be shown. */
import type { Engine } from './engine/engine.ts';
import { nextSaturday } from './engine/engine.ts';
import { RewardsService } from './rewards/service.ts';
import type { Store } from './engine/types.ts';
import type postgres from 'postgres';

const DAY = 86400_000;
export const WELCOME_COINS = 200;

type HabitSpec = { name: string; target: number; period: 'week' | 'month'; with?: string[]; days: number[] };
// `days`: which days ago (1 = yesterday) had a check-in. Three weeks back, never today.
const LIFE: Record<string, { companion: Record<string, string>; habits: HabitSpec[] }> = {
  ricky: {
    companion: { name: 'BMO', species: 'bear', color: '#B79CFF' },
    habits: [
      { name: 'Climbing', target: 2, period: 'week', with: ['arnav'], days: [2, 5, 9, 12, 16, 19] },
      { name: 'Guitar practice', target: 4, period: 'week', days: [1, 3, 4, 6, 8, 10, 11, 13, 15, 17, 18, 20] },
      { name: 'See live music', target: 2, period: 'month', days: [7, 14] },
    ],
  },
  arnav: {
    companion: { name: 'Pip', species: 'bunny', color: '#F6A8CC' },
    habits: [{ name: 'Reading', target: 3, period: 'week', days: [1, 3, 6, 8, 10, 13] }],
  },
  aditya: {
    companion: { name: 'Mochi', species: 'duck', color: '#FFD666' },
    habits: [
      { name: 'Running', target: 3, period: 'week', days: [1, 2, 4, 8, 9, 11, 15, 16, 18] },
      { name: 'Cooking at home', target: 1, period: 'week', days: [3, 10, 17] },
    ],
  },
};
// Arnav checks in to Ricky's shared Climbing habit on the same days Ricky does.
const SHARED_CHECKINS: Record<string, { habit: string; owner: string; days: number[] }[]> = { arnav: [{ habit: 'Climbing', owner: 'ricky', days: [2, 5, 9, 12, 16] }] };

export async function seedLife(store: Store & { sql: postgres.Sql; idle(): Promise<void> }, engine: Engine, id: (name: string) => string) {
  const real = Date.now(); let now = real;
  const rewards = new RewardsService(store.sql, engine, { now: () => now });
  const at = (daysAgo: number) => { now = real - daysAgo * DAY; };

  // Companions and onboarding (the app's own validation applies).
  for (const [who, life] of Object.entries(LIFE)) {
    engine.setCompanion(id(who), life.companion);
    engine.user(id(who)).onboarded = true;
  }
  store.save(); await store.idle();

  // Starting coins, through the ledger like every other coin.
  for (const who of Object.keys(LIFE)) await store.sql`insert into public.coin_ledger (user_id, delta, reason, ref) values (${id(who)}, ${WELCOME_COINS}, 'Welcome coins', 'seed:welcome') on conflict do nothing`;

  // Habits, back-dated three weeks so streaks count from then, then check-ins replayed day by day.
  const habitIds = new Map<string, string>();
  for (const [who, life] of Object.entries(LIFE)) for (const h of life.habits) {
    const { id: hid } = await rewards.createHabit(id(who), { name: h.name, target: h.target, period: h.period, friends: (h.with || []).map(id) });
    await store.sql`update public.habits set created_at = ${new Date(real - 22 * DAY)} where id = ${hid}`;
    habitIds.set(`${who}:${h.name}`, hid);
  }
  const events: { daysAgo: number; who: string; habit: string }[] = [];
  for (const [who, life] of Object.entries(LIFE)) for (const h of life.habits) for (const d of h.days) events.push({ daysAgo: d, who, habit: habitIds.get(`${who}:${h.name}`)! });
  for (const [who, list] of Object.entries(SHARED_CHECKINS)) for (const s of list) for (const d of s.days) events.push({ daysAgo: d, who, habit: habitIds.get(`${s.owner}:${s.habit}`)! });
  events.sort((a, b) => b.daysAgo - a.daysAgo);
  let checkins = 0;
  for (const e of events) { at(e.daysAgo); await rewards.checkin(id(e.who), e.habit, 'done'); checkins++; }
  now = real;
  // Each full bar left an offer. Claim all but the latest, as if they'd picked along the way; one waits to be opened.
  for (const who of Object.keys(LIFE)) {
    const open = await store.sql`select id, options from public.reward_offers where user_id = ${id(who)} and claimed_at is null order by created_at`;
    for (const o of open.slice(0, -1)) {
      const owned = new Set(engine.user(id(who)).items?.map(i => i.itemId));
      const pick = (o.options as { itemId: string }[]).find(x => !owned.has(x.itemId)) || o.options[0];
      await rewards.claimOffer(id(who), o.id, pick.itemId);
    }
  }

  // Wear something: the first accessory they picked, on the disco background.
  for (const who of Object.keys(LIFE)) {
    const acc = engine.user(id(who)).items?.find(i => i.source === 'reward' && engine.d.items?.[i.itemId]?.kind === 'accessory');
    if (acc) engine.equip(id(who), acc.itemId);
    engine.equip(id(who), 'bg-disco');
  }

  // Plans: one Ricky hosts that everyone said yes to (this Saturday), and one proposal waiting on Aditya's approval.
  const restaurantFor = (who: string) => engine.d.reviews.filter(r => r.userId === id(who) && r.rating >= 7).map(r => engine.d.places[r.placeId]).find(p => p && /restaurant|cafe|food|bar/i.test(p.category));
  const plans: string[] = [];
  const ricky = restaurantFor('ricky');
  if (ricky) {
    const { planId } = engine.createPlan(id('ricky'), { friends: [id('aditya'), id('arnav')], placeId: ricky.id, date: nextSaturday(), time: '19:00', allowance: 40 });
    await engine.jobs.get(planId);
    const p = engine.d.plans.find(x => x.id === planId)!;
    if (p.state === 'awaiting_approval') {
      engine.approve(id('ricky'), planId, p.revision);
      for (const who of ['aditya', 'arnav']) engine.rsvp(id(who), planId, 'in');
    }
    plans.push(`${p.title}: ${engine.d.plans.find(x => x.id === planId)!.state}`);
  }
  const aditya = restaurantFor('aditya');
  if (aditya) {
    const sunday = new Date(Date.parse(`${nextSaturday()}T12:00:00Z`) + DAY).toISOString().slice(0, 10);
    const { planId } = engine.createPlan(id('aditya'), { friends: [id('ricky')], placeId: aditya.id, date: sunday, time: '12:00', allowance: 30 });
    await engine.jobs.get(planId);
    const p = engine.d.plans.find(x => x.id === planId)!;
    plans.push(`${p.title}: ${p.state}`);
  }
  store.save(); await store.idle();
  const balances = await store.sql`select p.name, coalesce(sum(l.delta), 0)::int as coins from public.profiles p left join public.coin_ledger l on l.user_id = p.id where p.id in ${store.sql(Object.keys(LIFE).map(id))} group by p.name order by p.name`;
  return { checkins, plans, balances: balances.map(b => `${b.name} ${b.coins}`) };
}
