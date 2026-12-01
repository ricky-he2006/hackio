/** Push notifications, decided on the server (DECISIONS: Notifications).
 *  - Friend-triggered pushes (an invitation, a cancellation, someone can't make it) go out right away, held only by
 *    quiet hours.
 *  - Companion pushes (the daily digest, a plan happening today, opt-in habit reminders) are capped at 2 a day, and a
 *    kind the person keeps ignoring is sent less and less often.
 *  - Rewards are never pushed. Nothing private (taste, other people's details) goes in a push: names, places, times.
 *  Every push is logged with a dedupe ref, so ticking twice never sends twice. */
import type postgres from 'postgres';
import type { Engine } from '../engine/engine.ts';
import { assert, firstName } from '../engine/util.ts';
import { instant, local } from '../calendar/service.ts';

export type Kind = 'invite' | 'cancellation' | 'digest' | 'today' | 'habit' | 'friend_request';
export const COMPANION_KINDS: Kind[] = ['today', 'digest', 'habit'];
export const DAILY_CAP = 2;
const HOUR = 3600_000, DAY = 24 * HOUR;

export interface PushMessage { to: string; title: string; body: string; data: { id: string; href: string | null } }
/** Delivers messages; returns, per message, whether the device token is no longer valid. */
export type Sender = (messages: PushMessage[]) => Promise<{ ok: boolean; gone?: boolean }[]>;

/** Expo's push service. EXPO_ACCESS_TOKEN is optional (needed only if push security is turned on for the project). */
export const expoSender = (fetcher: typeof fetch = fetch): Sender => async messages => {
  const res = await fetcher('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json', ...(process.env.EXPO_ACCESS_TOKEN ? { authorization: `Bearer ${process.env.EXPO_ACCESS_TOKEN}` } : {}) },
    body: JSON.stringify(messages.map(m => ({ ...m, sound: 'default' }))),
  });
  if (!res.ok) throw new Error(`Expo push failed: ${res.status}`);
  const out = (await res.json()) as { data?: { status: string; details?: { error?: string } }[] };
  return messages.map((_, i) => { const t = out.data?.[i]; return { ok: t?.status === 'ok', gone: t?.details?.error === 'DeviceNotRegistered' }; });
};

const TOKEN = /^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]{10,80}\]$/;
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
export function inQuiet(time: string, start: string, end: string) {
  if (start === end) return false;
  return start < end ? time >= start && time < end : time >= start || time < end;
}
/** When something can be delivered: now, or the end of quiet hours. */
export function deliverAt(now: number, quietStart: string, quietEnd: string) {
  const l = local(new Date(now).toISOString());
  if (!inQuiet(l.time, quietStart, quietEnd)) return now;
  const date = quietStart > quietEnd && l.time >= quietStart ? addDays(l.date, 1) : l.date;
  return Date.parse(instant(date, quietEnd));
}
/** Back-off: after 3 ignored pushes of a kind in a row, wait 2, 4, then 8 days between them. Opening one resets it. */
export function backoffDays(ignoredInARow: number) { return ignoredInARow < 3 ? 0 : Math.min(8, 2 ** (ignoredInARow - 2)); }

export class NotifyService {
  sql: postgres.Sql; engine: Engine; send: Sender; now: () => number;
  /** Habits still short of their target (RewardsService), for opt-in habit reminders. */
  habitsFor?: (userId: string) => Promise<{ name: string; remaining: number; period: 'week' | 'month' }[]>;
  private timer: NodeJS.Timeout | null = null; private running = false;
  constructor(sql: postgres.Sql, engine: Engine, { send = expoSender(), now = () => Date.now() }: { send?: Sender; now?: () => number } = {}) {
    this.sql = sql; this.engine = engine; this.send = send; this.now = now;
    engine.onPush = (userId, kind, ref, title, body, href) => { this.enqueue(userId, kind, ref, title, body, href).catch(e => console.error('[notify] enqueue failed:', e)); };
  }

  async register(userId: string, token: unknown, platform: unknown) {
    assert(typeof token === 'string' && TOKEN.test(token), 'That isn’t a push token.');
    assert(platform === 'ios' || platform === 'android', 'Unknown platform.');
    // A device belongs to whoever signed in on it last.
    await this.sql`insert into public.push_tokens (token, user_id, platform) values (${token}, ${userId}, ${platform})
      on conflict (token) do update set user_id = excluded.user_id, last_seen_at = now()`;
    return { registered: true };
  }
  async unregister(userId: string, token: unknown) {
    await this.sql`delete from public.push_tokens where user_id = ${userId} and token = ${String(token || '')}`;
    return { ok: true };
  }
  /** The app reports a tapped notification; this is what back-off learns from. */
  async opened(userId: string, id: unknown) {
    if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/.test(id)) return { ok: true };
    await this.sql`update public.notifications_log set opened_at = coalesce(opened_at, now()) where id = ${id} and user_id = ${userId}`;
    return { ok: true };
  }
  /** Recent pushes, for the settings screen ("what Disco sent you"). */
  async recent(userId: string) {
    const rows = await this.sql`select id, kind, title, body, sent_at, dropped, created_at from public.notifications_log where user_id = ${userId} order by created_at desc limit 30`;
    return rows.map(r => ({ id: r.id, kind: r.kind, title: r.title, body: r.body, sentAt: r.sent_at, held: r.dropped, at: r.created_at }));
  }

  async enqueue(userId: string, kind: Kind, ref: string, title: string, body: string, href: string | null, at = this.now()) {
    const p = this.engine.notifyPrefs(userId);
    const when = deliverAt(at, p.quietStart, p.quietEnd);
    await this.sql`insert into public.notifications_log (user_id, kind, ref, title, body, href, deliver_after)
      values (${userId}, ${kind}, ${ref}, ${title.slice(0, 80)}, ${body.slice(0, 160)}, ${href}, ${new Date(when)}) on conflict (user_id, ref) do nothing`;
    if (when <= this.now()) await this.deliver();
  }

  /** Once a minute: queue today's digests, day-of reminders, and habit reminders that are due, then deliver. */
  tick = async () => {
    if (this.running) return; this.running = true;
    try { await this.schedule(); await this.deliver(); }
    catch (e) { console.error('[notify] tick failed:', e); }
    finally { this.running = false; }
  };

  async schedule() {
    const now = this.now(), l = local(new Date(now).toISOString());
    for (const u of Object.values(this.engine.d.users)) {
      // One person's failure (say, an account deleted mid-run) never holds up everyone else's.
      try { await this.scheduleFor(u.id, now, l); } catch (e) { console.error(`[notify] scheduling failed for one user:`, (e as Error).message); }
    }
  }
  private async scheduleFor(userId: string, now: number, l: { date: string; time: string }) {
    {
      const u = this.engine.user(userId), p = this.engine.notifyPrefs(u.id);
      if (!p.enabled) return;
      // Daily digest: holds and proposals waiting on this person, batched into one push at their chosen time.
      if (l.time >= p.digestTime) {
        const proposals = this.engine.d.plans.filter(x => x.hostId === u.id && (x.state === 'awaiting_approval' || x.state === 'needs_decision')).length;
        const ideas = this.engine.d.opportunities.filter(o => o.status === 'awaiting_interest' && o.participants.some(x => x.userId === u.id && x.interestStatus === 'pending')).length;
        const n = proposals + ideas;
        if (n) await this.enqueue(u.id, 'digest', `digest:${l.date}`, `${n} plan${n === 1 ? '' : 's'} to review`, proposals && ideas ? `${proposals} from your companion, ${ideas} idea${ideas === 1 ? '' : 's'} with friends.` : proposals ? 'Your companion lined them up. Approve, change, or pass.' : 'Friends want to go somewhere you both like.', 'plans', Date.parse(instant(l.date, p.digestTime)));
      }
      // Plans happening today: a reminder 3 hours before (or when quiet hours end).
      if (p.todayReminders) {
        for (const x of this.engine.d.plans) {
          if (x.option.date !== l.date || !['confirmed', 'booked'].includes(x.state) || !x.participants.includes(u.id)) continue;
          if (x.hostId !== u.id && x.rsvps[u.id] !== 'in') continue;
          const start = Date.parse(instant(x.option.date, x.option.time));
          if (start <= now || now < start - 3 * HOUR) continue;
          const others = x.participants.filter(y => y !== u.id).map(y => this.engine.d.users[y]).filter(Boolean).map(y => firstName(y!));
          const [h, m] = x.option.time.split(':').map(Number);
          await this.enqueue(u.id, 'today', `today:${x.id}`, `Today: ${x.option.place.name}`, `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''}${h >= 12 ? 'pm' : 'am'}${others.length ? ` with ${others.slice(0, 3).join(', ')}` : ''}.`, `plan:${x.id}`);
        }
      }
      // Habit reminders: opt-in, at their chosen time, only when a habit still has room this period. Never a guilt trip.
      if (p.habitReminders && this.habitsFor && l.time >= p.habitTime) {
        const open = (await this.habitsFor(u.id)).filter(h => h.remaining > 0);
        if (open.length) {
          const h = open[0];
          await this.enqueue(u.id, 'habit', `habit:${l.date}`, h.name, `${h.remaining} more this ${h.period} if you feel like it. One tap to check in.`, 'habits', Date.parse(instant(l.date, p.habitTime)));
        }
      }
    }
  }

  /** Send what's due, applying settings, the daily cap, and back-off. Rows only ever move from pending to sent or held. */
  async deliver() {
    const now = this.now();
    const due = await this.sql`select * from public.notifications_log where sent_at is null and dropped is null and deliver_after <= ${new Date(now)}
      order by case kind when 'invite' then 0 when 'cancellation' then 0 when 'friend_request' then 1 when 'today' then 2 when 'digest' then 3 else 4 end, created_at limit 200`;
    const out: { row: (typeof due)[number]; tokens: string[] }[] = [];
    for (const row of due) {
      const drop = async (why: string) => { await this.sql`update public.notifications_log set dropped = ${why} where id = ${row.id}`; };
      if (!this.engine.d.users[row.user_id]) {
        // Not loaded here: only drop it if the account is really gone; otherwise leave it for whoever has them loaded.
        const [p] = await this.sql`select 1 from public.profiles where id = ${row.user_id}`;
        if (!p) await drop('account gone');
        continue;
      }
      const p = this.engine.notifyPrefs(row.user_id);
      if (!p.enabled) { await drop('turned off'); continue; }
      if (row.kind === 'today' && !p.todayReminders) { await drop('turned off'); continue; }
      if (row.kind === 'habit' && !p.habitReminders) { await drop('turned off'); continue; }
      // Stale: a digest or reminder is only worth sending the same day.
      if (COMPANION_KINDS.includes(row.kind) && now - Date.parse(row.deliver_after) > 12 * HOUR) { await drop('stale'); continue; }
      if (COMPANION_KINDS.includes(row.kind)) {
        const dayStart = Date.parse(instant(local(new Date(now).toISOString()).date, '00:00'));
        const [{ n }] = await this.sql`select count(*)::int as n from public.notifications_log where user_id = ${row.user_id} and kind in ${this.sql(COMPANION_KINDS)} and sent_at >= ${new Date(dayStart)}`;
        if (n >= DAILY_CAP) { await drop('daily cap'); continue; }
        const recent = await this.sql`select sent_at, opened_at from public.notifications_log where user_id = ${row.user_id} and kind = ${row.kind} and sent_at is not null order by sent_at desc limit 6`;
        let ignored = 0; for (const r of recent) { if (r.opened_at) break; ignored++; }
        const wait = backoffDays(ignored);
        if (wait && now - Date.parse(recent[0].sent_at) < wait * DAY) { await drop('back-off'); continue; }
      }
      const tokens = (await this.sql`select token from public.push_tokens where user_id = ${row.user_id}`).map(t => t.token as string);
      if (!tokens.length) { await drop('no device'); continue; }
      // Claim the row before sending, so an overlapping run can't send it too.
      const claimed = await this.sql`update public.notifications_log set sent_at = ${new Date(now)} where id = ${row.id} and sent_at is null returning id`;
      if (claimed.length) out.push({ row, tokens });
    }
    if (!out.length) return 0;
    const messages = out.flatMap(({ row, tokens }) => tokens.map(to => ({ to, title: row.title, body: row.body, data: { id: row.id, href: row.href } })));
    try {
      const results = await this.send(messages);
      const gone = messages.filter((_, i) => results[i]?.gone).map(m => m.to);
      if (gone.length) await this.sql`delete from public.push_tokens where token in ${this.sql(gone)}`;
    } catch (e) { console.error('[notify] send failed:', e); }
    return messages.length;
  }

  start() { this.timer = setInterval(this.tick, 60_000); this.timer.unref(); }
  stop() { if (this.timer) clearInterval(this.timer); }
}
