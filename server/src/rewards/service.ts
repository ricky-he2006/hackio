/** Habits and rewards. The server is the source of truth: coins change only by appending to coin_ledger inside a
 *  per-person locked transaction, items are granted in the same transaction, and progress is computed from rows. */
import type { Sql, TransactionSql } from 'postgres';
import type { Engine } from '../engine/engine.ts';
import { nameProblem, cleanName } from '../engine/names.ts';
import { AppError, assert, firstName, isLive } from '../engine/util.ts';
import { instant } from '../calendar/service.ts';
import { barSizes, checkinCoins, COINS, doneInPeriod, progress, rewardOptions, segments, streak, type CheckinRow, type HabitRow, type Rule, type Stats } from './logic.ts';

const TZ = 'America/New_York';
export const todayLocal = (now = Date.now()) => new Date(now).toLocaleDateString('en-CA', { timeZone: TZ });
const iso = (v: unknown) => v instanceof Date ? v.toISOString() : String(v);
type Tx = TransactionSql | Sql;

export class RewardsService {
  private sql: Sql; private engine: Engine; private now: () => number;
  private timer: NodeJS.Timeout | null = null;
  constructor(sql: Sql, engine: Engine, { now = Date.now }: { now?: () => number } = {}) {
    this.sql = sql; this.engine = engine; this.now = now;
    // Engine events that earn coins. Each award has a unique ref, so a repeat is a no-op.
    engine.onTake = (userId: string, reviewId: string, placeId: string) => { void this.takePosted(userId, reviewId, placeId).catch(e => console.error('[rewards] take', e)); };
    engine.onReferral = (inviter: string, invitee: string) => { void this.sql`insert into public.referrals (inviter_id, invitee_id) values (${inviter}, ${invitee}) on conflict do nothing`.catch(() => {}); };
  }
  private today() { return todayLocal(this.now()); }
  /** Everything that changes coins or items runs here, one person at a time. */
  private locked<T>(userId: string, fn: (tx: TransactionSql) => Promise<T>) {
    return this.sql.begin(async tx => { await tx`select pg_advisory_xact_lock(hashtext(${userId}))`; return fn(tx); }) as Promise<T>;
  }
  private async award(tx: Tx, userId: string, delta: number, reason: string, ref: string) {
    const r = await tx`insert into public.coin_ledger (user_id, delta, reason, ref) values (${userId}, ${delta}, ${reason}, ${ref}) on conflict (user_id, ref) do nothing returning id`;
    return r.length ? delta : 0;
  }
  async balance(userId: string, tx: Tx = this.sql) { const [r] = await tx`select coalesce(sum(delta), 0)::int as b from public.coin_ledger where user_id = ${userId}`; return r.b as number; }
  private async grant(tx: Tx, userId: string, itemId: string, source: 'achievement' | 'shop' | 'reward', detail: string | null) {
    const r = await tx`insert into public.user_items (user_id, item_id, source, detail) values (${userId}, ${itemId}, ${source}, ${detail}) on conflict do nothing returning item_id`;
    // Keep the engine's in-memory copy in step (PgStore then sees the same row and writes nothing new).
    if (r.length) this.engine.grantItem(userId, itemId, source, detail);
    return r.length > 0;
  }

  // ------------------------------------------------------------ habits

  private async habitsFor(userId: string, tx: Tx = this.sql): Promise<(HabitRow & { ownerId: string; shared: boolean })[]> {
    const rows = await tx`select h.* from public.habits h where not h.archived and (h.owner_id = ${userId} or (h.shared and exists (select 1 from public.habit_members m where m.habit_id = h.id and m.user_id = ${userId}))) order by h.created_at`;
    return rows.map(r => ({ id: r.id, name: r.name, target: r.target, period: r.period, createdAt: iso(r.created_at), ownerId: r.owner_id, shared: r.shared }));
  }
  private async checkinsFor(userId: string, tx: Tx = this.sql, since = '2000-01-01'): Promise<(CheckinRow & { createdAt: string; source: string })[]> {
    const rows = await tx`select habit_id, day::text, kind, source, created_at from public.checkins where user_id = ${userId} and day >= ${since} order by day, created_at`;
    return rows.map(r => ({ habitId: r.habit_id, day: r.day, kind: r.kind, source: r.source, createdAt: iso(r.created_at) }));
  }

  async createHabit(userId: string, input: Record<string, unknown>) {
    const name = cleanName(String(input.name ?? '')), problem = nameProblem(name, { max: 40 });
    assert(!problem, problem?.replace('your companion', 'your habit') || '');
    const period = input.period === 'month' ? 'month' : 'week', target = Number(input.target);
    assert(Number.isInteger(target) && target >= 1 && target <= (period === 'week' ? 7 : 14), period === 'week' ? 'Pick 1 to 7 times a week.' : 'Pick 1 to 14 times a month.');
    const friends = Array.isArray(input.friends) ? [...new Set(input.friends.map(String))] : [];
    const me = this.engine.user(userId);
    assert(friends.every(f => me.friends.includes(f) && isLive(this.engine.d.users[f])) && friends.length <= 8, 'Share habits with friends who use Disco.');
    const count = (await this.habitsFor(userId)).filter(h => h.ownerId === userId).length;
    assert(count < 20, 'That’s a lot of habits. Archive one first.');
    return this.sql.begin(async tx => {
      const [h] = await tx`insert into public.habits (owner_id, name, target, period, shared) values (${userId}, ${name}, ${target}, ${period}, ${friends.length > 0}) returning id`;
      for (const f of [userId, ...friends]) await tx`insert into public.habit_members (habit_id, user_id) values (${h.id}, ${f}) on conflict do nothing`;
      // A new habit resizes the next bars, not the ones already running.
      return { id: h.id as string };
    });
  }
  async archiveHabit(userId: string, habitId: string) {
    const r = await this.sql`update public.habits set archived = true where id = ${habitId} and owner_id = ${userId} returning id`;
    if (!r.length) { const left = await this.sql`delete from public.habit_members where habit_id = ${habitId} and user_id = ${userId} returning habit_id`; assert(left.length, 'Habit not found.', 404); }
    return { ok: true };
  }

  // ------------------------------------------------------------ bars and offers

  private async ensureBars(tx: Tx, userId: string) {
    const sizes = barSizes(await this.habitsFor(userId, tx));
    // A person's first bars count from the beginning; later bars start when the previous one filled.
    await tx`insert into public.progress_bars (user_id, bar, size, started_at) values (${userId}, 'week', ${sizes.week}, 'epoch'), (${userId}, 'month', ${sizes.month}, 'epoch') on conflict do nothing`;
  }
  private async bars(tx: Tx, userId: string) {
    await this.ensureBars(tx, userId);
    const rows = await tx`select b.bar, b.size, b.started_at, (select count(*)::int from public.checkins c where c.user_id = b.user_id and c.kind = 'done' and c.created_at >= b.started_at) as progress
      from public.progress_bars b where b.user_id = ${userId}`;
    const get = (bar: string) => { const r = rows.find(x => x.bar === bar)!; return { progress: r.progress as number, size: r.size as number }; };
    const w = get('week'), m = get('month');
    return { week: { ...w, filled: segments(w.progress, w.size, 7), blocks: 7 }, month: { ...m, filled: segments(m.progress, m.size, 30), blocks: 30 } };
  }
  /** A full bar becomes a pick-one-of-three offer, and a new bar (sized to current habits) starts. */
  private async rollBars(tx: Tx, userId: string) {
    const b = await this.bars(tx, userId), offers: string[] = [];
    for (const bar of ['week', 'month'] as const) {
      if (b[bar].progress < b[bar].size) continue;
      const owned = new Set((await tx`select item_id from public.user_items where user_id = ${userId}`).map(r => r.item_id as string));
      const items = Object.values(this.engine.d.items || {});
      const signals = [...(await this.habitsFor(userId, tx)).map(h => h.name), ...(this.engine.tasteFor?.(userId)?.core || []), ...(this.engine.tasteFor?.(userId)?.phases.map(p => p.label) || [])];
      const options = rewardOptions(items, owned, signals, bar, b[bar].progress + this.now() % 7);
      if (options.length) { const [o] = await tx`insert into public.reward_offers (user_id, bar, options) values (${userId}, ${bar}, ${tx.json(options)}) returning id`; offers.push(o.id); }
      const size = barSizes(await this.habitsFor(userId, tx))[bar];
      // clock_timestamp, not now(): the check-in that filled this bar shares the transaction's now() and must not count again.
      await tx`update public.progress_bars set started_at = clock_timestamp(), size = ${size} where user_id = ${userId} and bar = ${bar}`;
    }
    return offers;
  }
  async claimOffer(userId: string, offerId: string, itemId: string) {
    return this.locked(userId, async tx => {
      const [o] = await tx`select * from public.reward_offers where id = ${offerId} and user_id = ${userId} for update`;
      assert(o && !o.claimed_at, 'That reward was already claimed.', 409);
      assert((o.options as { itemId: string }[]).some(x => x.itemId === itemId), 'Pick one of the three.');
      await tx`update public.reward_offers set chosen = ${itemId}, claimed_at = now() where id = ${offerId}`;
      await this.grant(tx, userId, itemId, 'reward', o.bar === 'week' ? 'Weekly reward' : 'Monthly reward');
      return { itemId };
    });
  }

  // ------------------------------------------------------------ check-ins

  /** One tap. ✓ counts (10 coins, half past the target); ✗ skips today. Rewards are shown in the app, not pushed. */
  async checkin(userId: string, habitId: string, kind: unknown) {
    assert(kind === 'done' || kind === 'skip', 'Choose done or skip.');
    const day = this.today();
    return this.locked(userId, async tx => {
      const habit = (await this.habitsFor(userId, tx)).find(h => h.id === habitId);
      assert(habit, 'Habit not found.', 404);
      const existing = await tx`select kind from public.checkins where habit_id = ${habitId} and user_id = ${userId} and day = ${day} and source = 'tap'`;
      assert(!existing.some(r => r.kind === 'done'), 'Already checked in today.', 409);
      if (kind === 'skip') {
        if (!existing.length) await tx`insert into public.checkins (habit_id, user_id, day, kind) values (${habitId}, ${userId}, ${day}, 'skip')`;
        return { skipped: true };
      }
      await tx`delete from public.checkins where habit_id = ${habitId} and user_id = ${userId} and day = ${day} and kind = 'skip'`;
      const before = doneInPeriod(habit, await this.checkinsFor(userId, tx), day);
      const [c] = await tx`insert into public.checkins (habit_id, user_id, day, kind) values (${habitId}, ${userId}, ${day}, 'done') returning id`;
      const coins = await this.award(tx, userId, checkinCoins(before, habit.target, 0), `Checked in: ${habit.name}`, `checkin:${c.id}`);
      return this.afterCheckin(tx, userId, habit, coins);
    });
  }
  private async afterCheckin(tx: Tx, userId: string, habit: HabitRow, coins: number) {
    const offers = await this.rollBars(tx, userId);
    const achievements = await this.evaluate(tx, userId);
    const cs = await this.checkinsFor(userId, tx);
    return { coins, streak: streak(habit, cs, this.today()).count, bars: await this.bars(tx, userId), offers, achievements, balance: await this.balance(userId, tx) };
  }

  // ------------------------------------------------------------ takes and plans

  /** Post a take: 5 coins (at most 5 a day); first time somewhere: 25. */
  async takePosted(userId: string, reviewId: string, placeId: string) {
    if (!isLive(this.engine.d.users[userId])) return;
    await this.locked(userId, async tx => {
      const [{ n }] = await tx`select count(*)::int as n from public.coin_ledger where user_id = ${userId} and ref like 'take:%' and (created_at at time zone ${TZ})::date = ${this.today()}`;
      if (n < COINS.takesPerDay) await this.award(tx, userId, COINS.take, 'Posted a take', `take:${reviewId}`);
      await this.award(tx, userId, COINS.newPlace, 'First time somewhere', `place:${placeId}`);
      await this.evaluate(tx, userId);
    });
  }

  /** Confirmed plans that have happened: coins (40, host +10), first-time-place coins, and an auto check-in for each
   *  person into a matching habit (with friends: +10 each). Runs once per plan. */
  async completePlans() {
    const done = new Set((await this.sql`select plan_id from public.plan_completions`).map(r => r.plan_id as string));
    const now = this.now();
    for (const p of this.engine.d.plans) {
      if (done.has(p.id) || !['confirmed', 'booked'].includes(p.state)) continue;
      const end = Date.parse(instant(p.option.date, p.option.time)) + (p.option.activity ? 2 : 1) * 3600_000;
      if (!(end < now)) continue;
      const people = p.participants.filter(x => isLive(this.engine.d.users[x]));
      // Recorded first so achievements evaluated below count this plan; ledger refs keep every award to once.
      await this.sql`insert into public.plan_completions (plan_id) values (${p.id}) on conflict do nothing`;
      for (const u of people) await this.locked(u, async tx => {
        await this.award(tx, u, COINS.planCompleted + (u === p.hostId ? COINS.planHost : 0), `Plan completed: ${p.title}`, `plan:${p.id}`);
        await this.award(tx, u, COINS.newPlace, 'First time somewhere', `place:${p.option.place.id}`);
        const habit = this.matchHabit(await this.habitsFor(u, tx), `${p.option.place.name} ${p.option.place.category} ${p.option.place.tags.join(' ')} ${p.title} ${p.option.activity?.name || ''} ${p.option.activity?.category || ''}`);
        if (habit) {
          const before = doneInPeriod(habit, await this.checkinsFor(u, tx), p.option.date), friends = people.length - 1;
          const [c] = await tx`insert into public.checkins (habit_id, user_id, day, kind, source, plan_id, with_friends) values (${habit.id}, ${u}, ${p.option.date}, 'done', 'plan', ${p.id}, ${friends}) on conflict do nothing returning id`;
          if (c) { await this.award(tx, u, checkinCoins(before, habit.target, friends), `Checked in with friends: ${habit.name}`, `checkin:${c.id}`); await this.rollBars(tx, u); }
        }
        await this.evaluate(tx, u);
      });
    }
  }
  /** The habit a plan counts toward: one whose name words show up in the place, activity, or plan. */
  private matchHabit(habits: HabitRow[], text: string) {
    const hay = ` ${text.toLowerCase().replace(/[^a-z0-9 ]/g, ' ')} `;
    return habits.find(h => h.name.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w.length >= 4).some(w => hay.includes(` ${w.replace(/(ing|s)$/, '')}`))) || null;
  }

  // ------------------------------------------------------------ achievements

  private async stats(tx: Tx, userId: string): Promise<Stats> {
    const [hs] = await tx`select coalesce(max(n), 0)::int as max, count(*)::int as kinds from (select habit_id, count(*) as n from public.checkins where user_id = ${userId} and kind = 'done' group by habit_id) x`;
    const [places] = await tx`select count(*)::int as n from public.coin_ledger where user_id = ${userId} and ref like 'place:%'`;
    const completed = new Set((await tx`select plan_id from public.plan_completions`).map(r => r.plan_id as string));
    const mine = this.engine.d.plans.filter(p => completed.has(p.id) && p.participants.includes(userId));
    const together = new Map<string, number>();
    for (const p of mine) for (const f of p.participants) if (f !== userId) together.set(f, (together.get(f) || 0) + 1);
    const best = [...together].sort((a, b) => b[1] - a[1])[0];
    const refs = (await tx`select inviter_id, invitee_id from public.referrals where inviter_id = ${userId} or invitee_id = ${userId}`).map(r => (r.inviter_id === userId ? r.invitee_id : r.inviter_id) as string);
    const habits = await this.habitsFor(userId, tx), cs = await this.checkinsFor(userId, tx);
    return { maxHabitSessions: hs.max, habitKinds: hs.kinds, newPlaces: places.n, maxPlansWithOneFriend: { count: best?.[1] || 0, friendId: best?.[0] || null },
      largestPlan: Math.max(0, ...mine.map(p => p.participants.length)), referralPlans: refs.filter(r => mine.some(p => p.participants.includes(r))),
      bestStreak: Math.max(0, ...habits.map(h => streak(h, cs, this.today()).count)) };
  }
  /** Awards any achievements newly reached. Paired ones (Duo, Plus One) reward the other person too. */
  private async evaluate(tx: Tx, userId: string, depth = 0): Promise<{ id: string; name: string; itemId: string | null }[]> {
    const s = await this.stats(tx, userId);
    const earned = new Set((await tx`select achievement_id from public.user_achievements where user_id = ${userId}`).map(r => r.achievement_id as string));
    const out: { id: string; name: string; itemId: string | null }[] = [];
    for (const a of await tx`select * from public.achievements order by sort`) {
      if (earned.has(a.id) || progress(a.rule as Rule, s) < (a.rule as Rule).count) continue;
      const partner = a.paired ? ((a.rule as Rule).type === 'plans_with_friend' ? s.maxPlansWithOneFriend.friendId : s.referralPlans[0] || null) : null;
      const detail = partner && this.engine.d.users[partner] ? `Unlocked: ${a.name} with ${firstName(this.engine.user(partner))}` : `Unlocked: ${a.name} (${a.description})`;
      await tx`insert into public.user_achievements (user_id, achievement_id, detail) values (${userId}, ${a.id}, ${detail}) on conflict do nothing`;
      if (a.reward_item) await this.grant(tx, userId, a.reward_item, 'achievement', detail);
      if (a.coins) await this.award(tx, userId, a.coins, `Achievement: ${a.name}`, `ach:${a.id}`);
      out.push({ id: a.id, name: a.name, itemId: a.reward_item });
      if (partner && depth === 0) {
        const theirs = await tx`select 1 from public.user_achievements where user_id = ${partner} and achievement_id = ${a.id}`;
        if (!theirs.length) {
          const pd = `Unlocked: ${a.name} with ${firstName(this.engine.user(userId))}`;
          await tx`insert into public.user_achievements (user_id, achievement_id, detail) values (${partner}, ${a.id}, ${pd}) on conflict do nothing`;
          if (a.reward_item) await this.grant(tx, partner, a.reward_item, 'achievement', pd);
        }
      }
    }
    return out;
  }

  // ------------------------------------------------------------ shop

  /** Buy from the fixed coin shop. Balance check, spend, and item grant happen together or not at all. */
  async buy(userId: string, itemId: string) {
    const item = this.engine.d.items?.[itemId];
    assert(item && item.tier === 'shop' && item.price, 'That isn’t in the shop.', 404);
    const now = this.now();
    assert((!item.startsAt || Date.parse(item.startsAt) <= now) && (!item.endsAt || Date.parse(item.endsAt) > now), 'That item isn’t available right now.', 409);
    return this.locked(userId, async tx => {
      const owned = await tx`select 1 from public.user_items where user_id = ${userId} and item_id = ${itemId}`;
      assert(!owned.length, 'You already have that.', 409);
      const balance = await this.balance(userId, tx);
      assert(balance >= item.price!, `You need ${item.price! - balance} more coins.`, 409);
      await tx`insert into public.coin_ledger (user_id, delta, reason, ref) values (${userId}, ${-item.price!}, ${`Bought ${item.name}`}, ${`buy:${itemId}`})`;
      await this.grant(tx, userId, itemId, 'shop', 'From the shop');
      return { itemId, balance: balance - item.price! };
    });
  }

  // ------------------------------------------------------------ the You screen

  async overview(userId: string) {
    const today = this.today();
    return this.sql.begin(async tx => {
      const habits = await this.habitsFor(userId, tx), cs = await this.checkinsFor(userId, tx);
      const members = habits.length ? await tx`select m.habit_id, m.user_id from public.habit_members m where m.habit_id in ${tx(habits.map(h => h.id))}` : [];
      const offers = await tx`select id, bar, options from public.reward_offers where user_id = ${userId} and claimed_at is null order by created_at`;
      const earned = await tx`select achievement_id, detail, earned_at from public.user_achievements where user_id = ${userId}`;
      const s = await this.stats(tx, userId);
      const catalog = await tx`select * from public.achievements order by sort`;
      const owned = new Set((await tx`select item_id from public.user_items where user_id = ${userId}`).map(r => r.item_id as string));
      const now = this.now();
      return {
        today, balance: await this.balance(userId, tx), bars: await this.bars(tx, userId),
        habits: habits.map(h => {
          const mine = cs.filter(c => c.habitId === h.id && c.day === today);
          const people = members.filter(m => m.habit_id === h.id && m.user_id !== userId).map(m => this.engine.d.users[m.user_id]).filter(Boolean).map(u => ({ id: u.id, name: firstName(u) }));
          return { id: h.id, name: h.name, target: h.target, period: h.period, shared: h.shared, isOwner: h.ownerId === userId, with: people,
            streak: streak(h, cs, today).count, done: doneInPeriod(h, cs, today), today: mine.some(c => c.kind === 'done') ? 'done' : mine.some(c => c.kind === 'skip') ? 'skip' : null };
        }),
        offers: offers.map(o => ({ id: o.id, bar: o.bar, options: o.options })),
        achievements: catalog.map(a => { const e = earned.find(x => x.achievement_id === a.id); return { id: a.id, name: a.name, description: a.description, itemId: a.reward_item, coins: a.coins, paired: a.paired,
          progress: progress(a.rule as Rule, s), count: (a.rule as Rule).count, earned: !!e, detail: e?.detail ?? null }; }),
        shop: Object.values(this.engine.d.items || {}).filter(i => i.tier === 'shop' && (!i.startsAt || Date.parse(i.startsAt) <= now) && (!i.endsAt || Date.parse(i.endsAt) > now))
          .sort((a, b) => Number(!!b.seasonal) - Number(!!a.seasonal) || a.sort - b.sort).map(i => ({ id: i.id, owned: owned.has(i.id) })),
      };
    });
  }
  /** Habits still short of their target this period (the calendar suggests time for these). */
  /** Each habit and its check-ins in the last six weeks, for taste (what someone actually does). */
  async activity(userId: string) {
    const since = new Date(this.now() - 42 * 86400_000).toISOString().slice(0, 10);
    const habits = await this.habitsFor(userId), cs = await this.checkinsFor(userId, this.sql, since);
    return habits.map(h => ({ name: h.name, sessions: cs.filter(c => c.habitId === h.id && c.kind === 'done').length }));
  }
  async remaining(userId: string) {
    const today = this.today(), habits = await this.habitsFor(userId), cs = await this.checkinsFor(userId);
    return habits.map(h => ({ id: h.id, name: h.name, remaining: Math.max(0, h.target - doneInPeriod(h, cs, today)), period: h.period })).filter(h => h.remaining > 0);
  }
  /** Coin history, newest first (only the person's own). */
  async ledger(userId: string) {
    return (await this.sql`select delta, reason, created_at from public.coin_ledger where user_id = ${userId} order by id desc limit 50`).map(r => ({ delta: r.delta, reason: r.reason, at: iso(r.created_at) }));
  }

  start(everyMs = 5 * 60_000) { this.stop(); this.timer = setInterval(() => { void this.completePlans().catch(e => console.error('[rewards] tick', e)); }, everyMs); this.timer.unref(); }
  stop() { if (this.timer) clearInterval(this.timer); this.timer = null; }
}
export { AppError };
