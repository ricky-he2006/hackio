/** Storage for calendars: connections (tokens encrypted), busy times read from them (titles encrypted or absent), and
 *  the events Disco wrote. Queried with SQL directly, like taste. */
import type { Sql } from 'postgres';
import { seal, unseal } from '../taste/crypto.ts';

export type Provider = 'google' | 'apple';
export interface Connection { provider: Provider; status: 'connected' | 'error'; secret: string | null; watch: { id: string; resourceId: string; expiration: string } | null; lastSyncedAt: string | null; error: string | null; connectedAt: string }
export interface CalEvent { source: Provider; externalId: string; start: string; end: string; allDay: boolean; title: string | null }
export interface Write { planId: string; externalId: string; state: 'tentative' | 'confirmed'; start: string }

export interface CalendarRepo {
  connections(userId: string): Promise<Connection[]>;
  allConnections(provider: Provider): Promise<{ userId: string; connection: Connection }[]>;
  saveConnection(userId: string, c: Connection): Promise<void>;
  removeConnection(userId: string, provider: Provider): Promise<void>;
  /** Replaces this source's events for the person (the whole synced window). */
  replaceEvents(userId: string, source: Provider, events: CalEvent[]): Promise<void>;
  events(userId: string, fromIso: string, toIso: string): Promise<CalEvent[]>;
  eventsFrom(fromIso: string): Promise<{ userId: string; event: CalEvent }[]>;
  writes(userId: string): Promise<Write[]>;
  saveWrite(userId: string, w: Write): Promise<void>;
  removeWrite(userId: string, planId: string): Promise<void>;
}

export class MemoryCalendarRepo implements CalendarRepo {
  private conns = new Map<string, Map<Provider, Connection>>();
  private evs = new Map<string, CalEvent[]>();
  private ws = new Map<string, Map<string, Write>>();
  async connections(u: string) { return [...(this.conns.get(u)?.values() || [])].map(c => structuredClone(c)); }
  async allConnections(p: Provider) { return [...this.conns].flatMap(([userId, m]) => m.has(p) ? [{ userId, connection: structuredClone(m.get(p)!) }] : []); }
  async saveConnection(u: string, c: Connection) { if (!this.conns.has(u)) this.conns.set(u, new Map()); this.conns.get(u)!.set(c.provider, structuredClone(c)); }
  async removeConnection(u: string, p: Provider) { this.conns.get(u)?.delete(p); this.evs.set(u, (this.evs.get(u) || []).filter(e => e.source !== p)); }
  async replaceEvents(u: string, s: Provider, events: CalEvent[]) { this.evs.set(u, [...(this.evs.get(u) || []).filter(e => e.source !== s), ...structuredClone(events)]); }
  async events(u: string, from: string, to: string) { return (this.evs.get(u) || []).filter(e => e.end > from && e.start < to).sort((a, b) => a.start.localeCompare(b.start)); }
  async eventsFrom(from: string) { return [...this.evs].flatMap(([userId, list]) => list.filter(e => e.end > from).map(event => ({ userId, event }))); }
  async writes(u: string) { return [...(this.ws.get(u)?.values() || [])]; }
  async saveWrite(u: string, w: Write) { if (!this.ws.has(u)) this.ws.set(u, new Map()); this.ws.get(u)!.set(w.planId, { ...w }); }
  async removeWrite(u: string, planId: string) { this.ws.get(u)?.delete(planId); }
  raw(u: string) { return { events: this.evs.get(u) || [], writes: [...(this.ws.get(u)?.values() || [])], connections: [...(this.conns.get(u)?.values() || [])] }; }
}

const iso = (v: unknown) => v instanceof Date ? v.toISOString() : v == null ? null : String(v);

export class PgCalendarRepo implements CalendarRepo {
  private sql: Sql; private key: Buffer;
  constructor(sql: Sql, key: Buffer) { this.sql = sql; this.key = key; }
  private conn = (r: Record<string, any>): Connection => ({ provider: r.provider, status: r.status, secret: r.secret ? unseal(this.key, r.secret) : null, watch: r.watch, lastSyncedAt: iso(r.last_synced_at), error: r.error, connectedAt: iso(r.connected_at)! });
  async connections(u: string) { return (await this.sql`select * from public.calendar_connections where user_id = ${u}`).map(this.conn); }
  async allConnections(p: Provider) { return (await this.sql`select * from public.calendar_connections where provider = ${p}`).map(r => ({ userId: r.user_id as string, connection: this.conn(r) })); }
  async saveConnection(u: string, c: Connection) {
    await this.sql`insert into public.calendar_connections (user_id, provider, status, secret, calendar_id, watch, last_synced_at, error, connected_at)
      values (${u}, ${c.provider}, ${c.status}, ${c.secret ? seal(this.key, c.secret) : null}, ${c.provider === 'google' ? 'primary' : null}, ${c.watch ? this.sql.json(c.watch) : null}, ${c.lastSyncedAt}, ${c.error}, ${c.connectedAt})
      on conflict (user_id, provider) do update set status = excluded.status, secret = excluded.secret, watch = excluded.watch, last_synced_at = excluded.last_synced_at, error = excluded.error`;
  }
  async removeConnection(u: string, p: Provider) {
    await this.sql.begin(async tx => { await tx`delete from public.calendar_connections where user_id = ${u} and provider = ${p}`; await tx`delete from public.calendar_events where user_id = ${u} and source = ${p}`; });
  }
  async replaceEvents(u: string, s: Provider, events: CalEvent[]) {
    await this.sql.begin(async tx => {
      await tx`delete from public.calendar_events where user_id = ${u} and source = ${s}`;
      for (let i = 0; i < events.length; i += 500) {
        const rows = events.slice(i, i + 500).map(e => ({ user_id: u, source: s, external_id: e.externalId, start_at: e.start, end_at: e.end, all_day: e.allDay, title: e.title ? seal(this.key, e.title) : null }));
        if (rows.length) await tx`insert into public.calendar_events ${tx(rows)} on conflict do nothing`;
      }
    });
  }
  private ev = (r: Record<string, any>): CalEvent => ({ source: r.source, externalId: r.external_id, start: iso(r.start_at)!, end: iso(r.end_at)!, allDay: r.all_day, title: r.title ? unseal(this.key, r.title) : null });
  async events(u: string, from: string, to: string) { return (await this.sql`select * from public.calendar_events where user_id = ${u} and end_at > ${from} and start_at < ${to} order by start_at`).map(this.ev); }
  async eventsFrom(from: string) { return (await this.sql`select user_id, source, external_id, start_at, end_at, all_day, null as title from public.calendar_events where end_at > ${from}`).map(r => ({ userId: r.user_id as string, event: this.ev(r) })); }
  async writes(u: string) { return (await this.sql`select * from public.calendar_writes where user_id = ${u}`).map(r => ({ planId: r.plan_id, externalId: r.external_id, state: r.state, start: iso(r.start_at)! })); }
  async saveWrite(u: string, w: Write) {
    await this.sql`insert into public.calendar_writes (user_id, plan_id, provider, external_id, state, start_at) values (${u}, ${w.planId}, 'google', ${w.externalId}, ${w.state}, ${w.start})
      on conflict (user_id, plan_id, provider) do update set external_id = excluded.external_id, state = excluded.state, start_at = excluded.start_at, updated_at = now()`;
  }
  async removeWrite(u: string, planId: string) { await this.sql`delete from public.calendar_writes where user_id = ${u} and plan_id = ${planId}`; }
}
