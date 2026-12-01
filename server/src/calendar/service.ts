/** Calendars: connect Google (server OAuth) or Apple (device-side), read busy times, keep tentative holds on Google in
 *  step with plans, and hand the engine each person's busy times. Friends' companions only ever get times. */
import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import type { Engine } from '../engine/engine.ts';
import type { Plan } from '../engine/types.ts';
import { assert, AppError, firstName } from '../engine/util.ts';
import { makeState, readState } from '../taste/pinterest.ts';
import type { Fetcher } from '../taste/letterboxd.ts';
import * as google from './google.ts';
import type { CalEvent, CalendarRepo, Connection, Provider } from './repo.ts';

export const TZ = 'America/New_York';
const HOUR = 3600_000, DAY = 24 * HOUR;
const WINDOW_DAYS = 60;
type Block = { date: string; start: string; end: string };

/** Local wall-clock date and time in the app's time zone. */
export function local(iso: string) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(iso)).map(p => [p.type, p.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}
/** A local date + time in the app's time zone, as an ISO instant. */
export function instant(date: string, time: string) {
  const guess = Date.parse(`${date}T${time}:00Z`);
  for (let i = 0, t = guess; i < 3; i++) { const l = local(new Date(t).toISOString()); const drift = Date.parse(`${l.date}T${l.time}:00Z`) - guess; if (!drift) return new Date(t).toISOString(); t -= drift; if (i === 2) return new Date(t).toISOString(); }
  return new Date(guess).toISOString();
}
/** Calendar events as engine busy blocks (local dates; multi-day events clamp to each day). All-day events don't block. */
export function toBlocks(events: CalEvent[]): Block[] {
  const out: Block[] = [];
  for (const e of events) {
    if (e.allDay) continue;
    const s = local(e.start), en = local(e.end);
    if (s.date === en.date) { if (s.time < en.time) out.push({ date: s.date, start: s.time, end: en.time }); continue; }
    out.push({ date: s.date, start: s.time, end: '23:59' });
    let d = s.date;
    for (let i = 0; i < 14; i++) { const next = new Date(Date.parse(`${d}T12:00:00Z`) + DAY).toISOString().slice(0, 10); if (next >= en.date) break; out.push({ date: next, start: '00:00', end: '23:59' }); d = next; }
    if (en.time > '00:00') out.push({ date: en.date, start: '00:00', end: en.time });
  }
  return out;
}

export interface CalendarOptions { fetcher?: Fetcher; stateSecret: Buffer; now?: () => number; webhookUrl?: string }

export class CalendarService {
  private cache = new Map<string, Block[]>();
  private repo: CalendarRepo; private engine: Engine; private fetcher: Fetcher; private secret: Buffer; private now: () => number; private webhookUrl?: string;
  private timer: NodeJS.Timeout | null = null; private pending = new Set<string>(); private flush: NodeJS.Timeout | null = null;
  /** Habits short of their target (RewardsService sets it), for suggested habit time. */
  habitsFor?: (userId: string) => Promise<{ id: string; name: string; remaining: number; period: 'week' | 'month' }[]>;
  constructor(repo: CalendarRepo, engine: Engine, opts: CalendarOptions) {
    this.repo = repo; this.engine = engine; this.fetcher = opts.fetcher || fetch; this.secret = opts.stateSecret; this.now = opts.now || Date.now; this.webhookUrl = opts.webhookUrl;
    engine.externalBusy = id => this.cache.get(id) || [];
  }

  async warm() {
    const all = await this.repo.eventsFrom(new Date(this.now() - DAY).toISOString());
    const byUser = new Map<string, CalEvent[]>();
    for (const { userId, event } of all) { if (!byUser.has(userId)) byUser.set(userId, []); byUser.get(userId)!.push(event); }
    for (const [u, evs] of byUser) this.cache.set(u, toBlocks(evs));
  }
  private async recache(userId: string) {
    const evs = await this.repo.events(userId, new Date(this.now() - DAY).toISOString(), new Date(this.now() + WINDOW_DAYS * DAY).toISOString());
    this.cache.set(userId, toBlocks(evs));
  }

  async status(userId: string) {
    const conns = await this.repo.connections(userId);
    return { connections: conns.map(c => ({ provider: c.provider, status: c.status, lastSyncedAt: c.lastSyncedAt, error: c.error })), googleConfigured: google.googleConfigured(), holdExpiryHours: this.engine.holdHours(userId) };
  }

  // ---------------------------------------------------------------- Google

  googleStart(userId: string) {
    assert(google.googleConfigured(), 'Google Calendar isn’t set up on this server yet.', 503);
    return { url: google.authorizeUrl(makeState(userId, this.secret, this.now())) };
  }
  async googleCallback(code: unknown, state: unknown, denied?: unknown): Promise<string> {
    const userId = readState(String(state || ''), this.secret, this.now());
    if (!userId || !this.engine.d.users[userId]) return 'disco://adventures?google=error';
    if (denied || typeof code !== 'string' || !code) return 'disco://adventures?google=cancelled';
    try {
      const t = await google.exchange(code, this.fetcher);
      await this.repo.saveConnection(userId, { provider: 'google', status: 'connected', secret: JSON.stringify({ accessToken: t.accessToken, refreshToken: t.refreshToken, expiresAt: t.expiresAt }), watch: null, lastSyncedAt: null, error: null, connectedAt: new Date(this.now()).toISOString() });
      await this.syncGoogle(userId);
      await this.ensureWatch(userId);
      await this.reconcile(userId);
      return 'disco://adventures?google=connected';
    } catch { return 'disco://adventures?google=error'; }
  }
  private async tokens(userId: string, c: Connection): Promise<google.Tokens> {
    let t = JSON.parse(c.secret || '{}') as google.Tokens;
    if (t.expiresAt && Date.parse(t.expiresAt) < this.now() + 5 * 60_000) {
      t = await google.refresh(t, this.fetcher);
      await this.repo.saveConnection(userId, { ...c, secret: JSON.stringify(t) });
    }
    return t;
  }
  private async google(userId: string) { return (await this.repo.connections(userId)).find(c => c.provider === 'google') || null; }
  private async fail(userId: string, c: Connection, e: any) {
    await this.repo.saveConnection(userId, { ...c, status: e?.expired ? 'error' : c.status, error: String(e?.message || 'Couldn’t reach Google Calendar.').slice(0, 160) });
  }

  /** Re-reads the next 60 days of busy times. Titles are stored encrypted, for the owner's own calendar view. */
  async syncGoogle(userId: string) {
    const c = await this.google(userId); if (!c) return 0;
    try {
      const t = await this.tokens(userId, c);
      const items = await google.listEvents(t, new Date(this.now() - DAY).toISOString(), new Date(this.now() + WINDOW_DAYS * DAY).toISOString(), this.fetcher);
      const events: CalEvent[] = items.filter(google.blocksTime).flatMap(e => {
        const allDay = !e.start.dateTime;
        const start = e.start.dateTime ? new Date(e.start.dateTime).toISOString() : `${e.start.date}T05:00:00.000Z`;
        const end = e.end.dateTime ? new Date(e.end.dateTime).toISOString() : `${e.end.date}T05:00:00.000Z`;
        return start < end ? [{ source: 'google' as const, externalId: String(e.id).slice(0, 200), start, end, allDay, title: e.summary ? String(e.summary).slice(0, 120) : null }] : [];
      });
      await this.repo.replaceEvents(userId, 'google', events);
      await this.repo.saveConnection(userId, { ...(await this.google(userId))!, status: 'connected', error: null, lastSyncedAt: new Date(this.now()).toISOString() });
      await this.recache(userId);
      return events.length;
    } catch (e) { await this.fail(userId, c, e); return 0; }
  }

  private channelToken(userId: string) { return `${userId}.${createHmac('sha256', this.secret).update(`watch:${userId}`).digest('base64url')}`; }
  /** Push notifications for changes, renewed a day before they lapse. */
  async ensureWatch(userId: string) {
    if (!this.webhookUrl) return;
    const c = await this.google(userId); if (!c || c.status !== 'connected') return;
    if (c.watch && Date.parse(c.watch.expiration) > this.now() + DAY) return;
    try {
      const t = await this.tokens(userId, c);
      if (c.watch) await google.stopChannel(t, { id: c.watch.id, resourceId: c.watch.resourceId }, this.fetcher).catch(() => {});
      const r = await google.watch(t, { id: randomUUID(), token: this.channelToken(userId), address: this.webhookUrl }, this.fetcher);
      if (r) await this.repo.saveConnection(userId, { ...(await this.google(userId))!, watch: { id: r.id, resourceId: r.resourceId, expiration: new Date(Number(r.expiration) || this.now() + 7 * DAY).toISOString() } });
    } catch (e) { await this.fail(userId, c, e); }
  }
  /** Google's push: a bare "something changed" with our channel token. Anything else is ignored. */
  async webhook(headers: Record<string, string | string[] | undefined>) {
    const token = String(headers['x-goog-channel-token'] || ''), [userId, sig] = token.split('.');
    if (!userId || !sig) return false;
    const want = Buffer.from(this.channelToken(userId).split('.')[1]), got = Buffer.from(sig);
    if (want.length !== got.length || !timingSafeEqual(want, got)) return false;
    if (headers['x-goog-resource-state'] === 'sync') return true;
    void this.syncGoogle(userId);
    return true;
  }

  // ---------------------------------------------------------------- Apple (on the device)

  /** The phone reads its own calendars and sends busy times only. Titles never leave the device. */
  async uploadApple(userId: string, input: unknown) {
    assert(Array.isArray(input) && input.length <= 2000, 'Send at most 2,000 busy times.');
    const from = this.now() - 2 * DAY, to = this.now() + (WINDOW_DAYS + 2) * DAY;
    const events: CalEvent[] = [];
    for (const raw of input as any[]) {
      const start = Date.parse(raw?.start), end = Date.parse(raw?.end);
      if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end || end < from || start > to || end - start > 14 * DAY) continue;
      events.push({ source: 'apple', externalId: String(raw?.id ?? `${start}:${end}`).slice(0, 200), start: new Date(start).toISOString(), end: new Date(end).toISOString(), allDay: !!raw?.allDay, title: null });
    }
    const existing = (await this.repo.connections(userId)).find(c => c.provider === 'apple');
    await this.repo.saveConnection(userId, { provider: 'apple', status: 'connected', secret: null, watch: null, lastSyncedAt: new Date(this.now()).toISOString(), error: null, connectedAt: existing?.connectedAt || new Date(this.now()).toISOString() });
    await this.repo.replaceEvents(userId, 'apple', events);
    await this.recache(userId);
    return { saved: events.length };
  }

  async disconnect(userId: string, provider: unknown) {
    assert(provider === 'google' || provider === 'apple', 'Choose a calendar.');
    if (provider === 'google') {
      const c = await this.google(userId);
      if (c) {
        try {
          const t = await this.tokens(userId, c);
          if (c.watch) await google.stopChannel(t, { id: c.watch.id, resourceId: c.watch.resourceId }, this.fetcher).catch(() => {});
          // Take Disco's holds back off their calendar.
          for (const w of await this.repo.writes(userId)) { await google.deleteEvent(t, w.externalId, this.fetcher).catch(() => {}); await this.repo.removeWrite(userId, w.planId); }
        } catch { /* tokens already gone: nothing we can remove */ }
      }
    }
    await this.repo.removeConnection(userId, provider as Provider);
    await this.recache(userId);
    return { disconnected: true };
  }

  // ---------------------------------------------------------------- holds on Google

  /** The plans that should appear on this person's calendar, and whether each is still tentative. */
  holdsFor(userId: string) {
    return this.engine.d.plans.filter(p => p.participants.includes(userId) && p.state !== 'cancelled' && (
      (p.hostId === userId && (p.invitedOnce || p.state === 'awaiting_approval')) ||
      (p.hostId !== userId && p.invitedOnce && this.engine.approvedCurrent(p) && p.rsvps[userId] !== 'out')
    )).map(p => ({ p, confirmed: ['confirmed', 'booked'].includes(p.state) }));
  }
  private eventBody(p: Plan, confirmed: boolean) {
    const start = instant(p.option.date, p.option.time), end = new Date(Date.parse(start) + (p.option.activity ? 2 : 1) * HOUR).toISOString();
    return { summary: confirmed ? p.title : `Proposed: ${p.title}`, status: confirmed ? 'confirmed' : 'tentative', location: [p.option.place.name, p.option.place.address].filter(Boolean).join(', '),
      description: confirmed ? 'Planned with Disco.' : 'A tentative hold from Disco. Approve or change it in the app.',
      start: { dateTime: start, timeZone: TZ }, end: { dateTime: end, timeZone: TZ }, transparency: 'opaque', extendedProperties: { private: { disco: '1', planId: p.id } } };
  }
  /** Adds, moves, confirms, or removes Disco's events on this person's Google calendar so they match their holds. */
  async reconcile(userId: string) {
    const c = await this.google(userId); if (!c || c.status !== 'connected') return;
    try {
      const t = await this.tokens(userId, c);
      const want = new Map(this.holdsFor(userId).map(h => [h.p.id, h]));
      const have = new Map((await this.repo.writes(userId)).map(w => [w.planId, w]));
      for (const [planId, w] of have) if (!want.has(planId)) { await google.deleteEvent(t, w.externalId, this.fetcher); await this.repo.removeWrite(userId, planId); }
      for (const [planId, { p, confirmed }] of want) {
        const body = this.eventBody(p, confirmed), state = confirmed ? 'confirmed' as const : 'tentative' as const, w = have.get(planId);
        if (!w) { const r = await google.insertEvent(t, body, this.fetcher); if (r?.id) await this.repo.saveWrite(userId, { planId, externalId: r.id, state, start: body.start.dateTime }); }
        else if (w.state !== state || w.start !== body.start.dateTime) {
          const r = await google.patchEvent(t, w.externalId, body, this.fetcher);
          if (r?.id) await this.repo.saveWrite(userId, { planId, externalId: r.id, state, start: body.start.dateTime });
          else { const n = await google.insertEvent(t, body, this.fetcher); if (n?.id) await this.repo.saveWrite(userId, { planId, externalId: n.id, state, start: body.start.dateTime }); }
        }
      }
    } catch (e) { await this.fail(userId, c, e); }
  }
  /** Plans changed: reconcile everyone with a Google calendar, a moment later (bursts of saves become one pass). */
  onPlansChanged() {
    if (this.flush) return;
    this.flush = setTimeout(async () => { this.flush = null; for (const { userId } of await this.repo.allConnections('google')) await this.reconcile(userId).catch(() => {}); }, 1500);
    this.flush.unref?.();
  }

  // ---------------------------------------------------------------- the owner's week

  /** The owner's own calendar for a week (or up to six, for the month view): their events (Google titles shown to them
   *  only) and their holds. Suggested habit times are a this-week idea, so they come only with a single week. */
  async week(userId: string, startDate: unknown, dayCount: unknown = 7) {
    const start = typeof startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(startDate) ? startDate : local(new Date(this.now()).toISOString()).date;
    const n = Number(dayCount), days = Number.isInteger(n) && n >= 1 && n <= 42 ? n : 7;
    const from = instant(start, '00:00'), to = new Date(Date.parse(from) + days * DAY).toISOString();
    const events = (await this.repo.events(userId, from, to)).map(e => ({ source: e.source, start: e.start, end: e.end, allDay: e.allDay, title: e.title }));
    const manual = (this.engine.user(userId).calendar || []).filter(b => b.date >= start && b.date < to.slice(0, 10)).map(b => ({ source: 'disco' as const, start: instant(b.date, b.start), end: instant(b.date, b.end), allDay: false, title: b.title, id: b.id }));
    const holds = this.engine.d.plans.filter(p => p.participants.includes(userId) && p.state !== 'cancelled' && (p.hostId === userId || p.invitedOnce) && p.option.date >= start && p.option.date < to.slice(0, 10)).map(p => {
      const s = instant(p.option.date, p.option.time);
      const others = p.participants.filter(x => x !== userId).map(x => firstName(this.engine.user(x)));
      const mine = p.rsvps[userId];
      const kind = ['confirmed', 'booked'].includes(p.state) || (p.hostId !== userId && mine === 'in') ? 'plan' : 'proposed';
      return { planId: p.id, title: p.title, start: s, end: new Date(Date.parse(s) + (p.option.activity ? 2 : 1) * HOUR).toISOString(), kind, state: p.state, isHost: p.hostId === userId, others, myRsvp: mine ?? null };
    });
    const habits = days <= 7 ? await this.habitSlots(userId, start, [...events, ...manual], holds) : [];
    const review = this.engine.d.plans.filter(p => p.participants.includes(userId) && ((p.hostId === userId && p.state === 'awaiting_approval') || (p.hostId !== userId && p.invitedOnce && this.engine.canRsvp(p) && ['pending', 'reconfirm'].includes(p.rsvps[userId] || '')))).map(p => p.id);
    return { start, events: [...events, ...manual], holds: [...holds, ...habits], review };
  }

  /** Suggested habit time: for each habit still short this week, the first free 90 minutes on one of the person's usual
   *  days and hours (from today on), never overlapping their events, plans, or another habit; right after a plan if one
   *  ends in their window that day. Shown on their calendar only, as a dashed HABIT block. */
  private async habitSlots(userId: string, start: string, events: { start: string; end: string; allDay: boolean }[], holds: { start: string; end: string; title: string }[]) {
    if (!this.habitsFor) return [];
    const habits = (await this.habitsFor(userId)).filter(h => h.period === 'week' || h.remaining > 0).slice(0, 6);
    if (!habits.length) return [];
    const ctx = this.engine.user(userId).private, today = local(new Date(this.now()).toISOString()).date;
    const taken = [...events.filter(e => !e.allDay), ...holds].map(e => [Date.parse(e.start), Date.parse(e.end)]);
    const out: { planId: string; title: string; start: string; end: string; kind: 'habit'; state: string; isHost: boolean; others: string[]; myRsvp: null; note: string; habitId: string }[] = [];
    // Half an hour of breathing room around everything else, so a habit never starts the moment a plan ends.
    const GAP = 30 * 60_000, free = (a: number, b: number) => !taken.some(([x, y]) => a - GAP < y && x < b + GAP);
    for (const h of habits) {
      for (let i = 0; i < Math.min(h.remaining, 3); i++) {
        let placed = false;
        for (let d = 0; d < 7 && !placed; d++) {
          const date = new Date(Date.parse(`${start}T12:00:00Z`) + d * DAY).toISOString().slice(0, 10);
          if (date < today || !ctx.days.includes(new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' }) as never)) continue;
          if (out.some(o => o.habitId === h.id && o.start.slice(0, 10) === instant(date, '12:00').slice(0, 10))) continue;
          const winStart = Date.parse(instant(date, ctx.start)), winEnd = Date.parse(instant(date, ctx.end));
          const after = holds.filter(x => Date.parse(x.end) >= winStart && Date.parse(x.end) + 90 * 60_000 <= winEnd && local(x.end).date === date).map(x => ({ t: Date.parse(x.end) + 30 * 60_000, note: `after ${x.title.toLowerCase()}` }));
          const candidates = [...after, ...Array.from({ length: Math.max(0, Math.floor((winEnd - winStart) / (30 * 60_000))) }, (_, k) => ({ t: winStart + k * 30 * 60_000, note: '' }))];
          for (const c of candidates) {
            const a = c.t, b = a + 90 * 60_000;
            if (b > winEnd || a < this.now() || !free(a, b)) continue;
            taken.push([a, b]); placed = true;
            out.push({ planId: `habit:${h.id}:${date}`, habitId: h.id, title: h.name, start: new Date(a).toISOString(), end: new Date(b).toISOString(), kind: 'habit', state: 'suggested', isHost: true, others: [], myRsvp: null, note: c.note });
            break;
          }
        }
      }
    }
    return out;
  }

  tick = async () => {
    for (const { userId, connection } of await this.repo.allConnections('google')) {
      if (connection.status !== 'connected') continue;
      if (!connection.lastSyncedAt || Date.parse(connection.lastSyncedAt) < this.now() - 6 * HOUR) await this.syncGoogle(userId);
      await this.ensureWatch(userId);
      await this.reconcile(userId);
    }
  };
  start(everyMs = 10 * 60_000) { this.stop(); this.timer = setInterval(() => { void this.tick().catch(e => console.error('[calendar] tick failed', e)); }, everyMs); this.timer.unref(); }
  stop() { if (this.timer) clearInterval(this.timer); this.timer = null; if (this.flush) clearTimeout(this.flush); }
}
export { AppError };
