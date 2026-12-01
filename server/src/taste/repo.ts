/** Storage for taste: versions (encrypted), raw signals, connected sources, schedule. Queried directly with SQL rather
 *  than loaded into the engine's memory, since a Letterboxd history alone can be thousands of rows. */
import type { Sql } from 'postgres';
import { seal, unseal } from './crypto.ts';

export type SignalSource = 'letterboxd' | 'pinterest' | 'share' | 'disco' | 'lastfm';
export interface Signal { source: SignalSource; externalId: string; kind: string; title: string; detail: Record<string, unknown>; occurredAt: string }
export interface Version { version: number; source: 'rewrite' | 'edit' | 'initial'; markdown: string; createdAt: string }
export type SourceName = 'letterboxd' | 'pinterest' | 'share' | 'lastfm';
export interface Source { source: SourceName; status: 'connected' | 'error'; config: Record<string, unknown>; secret: string | null; lastPolledAt: string | null; nextPollAt: string | null; error: string | null; connectedAt: string }
export interface TasteState { nextRewriteAt: string; lastRewriteAt: string | null; pinned: Record<string, string[]>; suppressed: Record<string, string[]> }

export interface TasteRepo {
  latest(userId: string): Promise<Version | null>;
  addVersion(userId: string, source: Version['source'], markdown: string): Promise<number>;
  state(userId: string): Promise<TasteState | null>;
  saveState(userId: string, state: TasteState): Promise<void>;
  /** Inserts new signals, skipping ones already stored (same source + externalId). Returns how many were new. */
  addSignals(userId: string, signals: Signal[]): Promise<number>;
  signals(userId: string, sinceIso: string, limit?: number): Promise<Signal[]>;
  countSignals(userId: string): Promise<Record<string, number>>;
  sources(userId: string): Promise<Source[]>;
  saveSource(userId: string, source: Source): Promise<void>;
  removeSource(userId: string, source: SourceName): Promise<void>;
  dueSources(nowIso: string, limit: number): Promise<{ userId: string; source: Source }[]>;
  dueRewrites(nowIso: string, limit: number): Promise<string[]>;
  /** Everything taste-related for this person: versions, signals, sources, schedule. */
  deleteAll(userId: string): Promise<void>;
}

export class MemoryTasteRepo implements TasteRepo {
  private versions = new Map<string, Version[]>();
  private states = new Map<string, TasteState>();
  private sigs = new Map<string, Signal[]>();
  private srcs = new Map<string, Map<SourceName, Source>>();
  async latest(u: string) { return this.versions.get(u)?.at(-1) ?? null; }
  async addVersion(u: string, source: Version['source'], markdown: string) {
    const list = this.versions.get(u) || []; const version = (list.at(-1)?.version || 0) + 1;
    list.push({ version, source, markdown, createdAt: new Date().toISOString() }); this.versions.set(u, list); return version;
  }
  async state(u: string) { const s = this.states.get(u); return s ? structuredClone(s) : null; }
  async saveState(u: string, s: TasteState) { this.states.set(u, structuredClone(s)); }
  async addSignals(u: string, signals: Signal[]) {
    const list = this.sigs.get(u) || []; let added = 0;
    for (const s of signals) if (!list.some(x => x.source === s.source && x.externalId === s.externalId)) { list.push(structuredClone(s)); added++; }
    this.sigs.set(u, list); return added;
  }
  async signals(u: string, since: string, limit = 2000) { return (this.sigs.get(u) || []).filter(s => s.occurredAt >= since).sort((a, b) => b.occurredAt.localeCompare(a.occurredAt)).slice(0, limit); }
  async countSignals(u: string) { const out: Record<string, number> = {}; for (const s of this.sigs.get(u) || []) out[s.source] = (out[s.source] || 0) + 1; return out; }
  async sources(u: string) { return [...(this.srcs.get(u)?.values() || [])].map(s => structuredClone(s)); }
  async saveSource(u: string, s: Source) { if (!this.srcs.has(u)) this.srcs.set(u, new Map()); this.srcs.get(u)!.set(s.source, structuredClone(s)); }
  async removeSource(u: string, source: SourceName) { this.srcs.get(u)?.delete(source); }
  async dueSources(now: string, limit: number) {
    const out: { userId: string; source: Source }[] = [];
    for (const [userId, m] of this.srcs) for (const s of m.values()) if (s.status === 'connected' && s.nextPollAt && s.nextPollAt <= now) out.push({ userId, source: structuredClone(s) });
    return out.slice(0, limit);
  }
  async dueRewrites(now: string, limit: number) { return [...this.states].filter(([, s]) => s.nextRewriteAt <= now).sort((a, b) => a[1].nextRewriteAt.localeCompare(b[1].nextRewriteAt)).slice(0, limit).map(([u]) => u); }
  async deleteAll(u: string) { this.versions.delete(u); this.states.delete(u); this.sigs.delete(u); this.srcs.delete(u); }
  /** Test helper: what is stored, as stored. */
  raw(u: string) { return { versions: this.versions.get(u) || [], signals: this.sigs.get(u) || [], sources: [...(this.srcs.get(u)?.values() || [])] }; }
}

const iso = (v: unknown) => v instanceof Date ? v.toISOString() : v == null ? null : String(v);

export class PgTasteRepo implements TasteRepo {
  private sql: Sql; private key: Buffer;
  constructor(sql: Sql, key: Buffer) { this.sql = sql; this.key = key; }
  async latest(u: string) {
    const [r] = await this.sql`select version, source, content, created_at from public.taste_versions where user_id = ${u} order by version desc limit 1`;
    return r ? { version: r.version, source: r.source, markdown: unseal(this.key, r.content), createdAt: iso(r.created_at)! } : null;
  }
  async addVersion(u: string, source: Version['source'], markdown: string) {
    const [r] = await this.sql`insert into public.taste_versions (user_id, version, source, content)
      values (${u}, coalesce((select max(version) from public.taste_versions where user_id = ${u}), 0) + 1, ${source}, ${seal(this.key, markdown)}) returning version`;
    return r.version as number;
  }
  async state(u: string) {
    const [r] = await this.sql`select * from public.taste_state where user_id = ${u}`;
    return r ? { nextRewriteAt: iso(r.next_rewrite_at)!, lastRewriteAt: iso(r.last_rewrite_at), pinned: r.pinned, suppressed: r.suppressed } : null;
  }
  async saveState(u: string, s: TasteState) {
    await this.sql`insert into public.taste_state (user_id, next_rewrite_at, last_rewrite_at, pinned, suppressed)
      values (${u}, ${s.nextRewriteAt}, ${s.lastRewriteAt}, ${this.sql.json(s.pinned)}, ${this.sql.json(s.suppressed)})
      on conflict (user_id) do update set next_rewrite_at = excluded.next_rewrite_at, last_rewrite_at = excluded.last_rewrite_at, pinned = excluded.pinned, suppressed = excluded.suppressed`;
  }
  async addSignals(u: string, signals: Signal[]) {
    let added = 0;
    for (let i = 0; i < signals.length; i += 500) {
      const rows = signals.slice(i, i + 500).map(s => ({ user_id: u, source: s.source, external_id: s.externalId, kind: s.kind, title: s.title, detail: this.sql.json(s.detail as any), occurred_at: s.occurredAt }));
      const r = await this.sql`insert into public.taste_signals ${this.sql(rows as any)} on conflict (user_id, source, external_id) do nothing returning id`;
      added += r.length;
    }
    return added;
  }
  async signals(u: string, since: string, limit = 2000) {
    const rows = await this.sql`select source, external_id, kind, title, detail, occurred_at from public.taste_signals where user_id = ${u} and occurred_at >= ${since} order by occurred_at desc limit ${limit}`;
    return rows.map(r => ({ source: r.source, externalId: r.external_id, kind: r.kind, title: r.title, detail: r.detail, occurredAt: iso(r.occurred_at)! }));
  }
  async countSignals(u: string) {
    const rows = await this.sql`select source, count(*)::int as n from public.taste_signals where user_id = ${u} group by source`;
    return Object.fromEntries(rows.map(r => [r.source, r.n]));
  }
  private source = (r: Record<string, any>): Source => ({ source: r.source, status: r.status, config: r.config, secret: r.secret ? unseal(this.key, r.secret) : null,
    lastPolledAt: iso(r.last_polled_at), nextPollAt: iso(r.next_poll_at), error: r.error, connectedAt: iso(r.connected_at)! });
  async sources(u: string) { return (await this.sql`select * from public.taste_sources where user_id = ${u} order by source`).map(this.source); }
  async saveSource(u: string, s: Source) {
    await this.sql`insert into public.taste_sources (user_id, source, status, config, secret, last_polled_at, next_poll_at, error, connected_at)
      values (${u}, ${s.source}, ${s.status}, ${this.sql.json(s.config as any)}, ${s.secret ? seal(this.key, s.secret) : null}, ${s.lastPolledAt}, ${s.nextPollAt}, ${s.error}, ${s.connectedAt})
      on conflict (user_id, source) do update set status = excluded.status, config = excluded.config, secret = excluded.secret, last_polled_at = excluded.last_polled_at,
        next_poll_at = excluded.next_poll_at, error = excluded.error`;
  }
  async removeSource(u: string, source: SourceName) { await this.sql`delete from public.taste_sources where user_id = ${u} and source = ${source}`; }
  async dueSources(now: string, limit: number) {
    const rows = await this.sql`select * from public.taste_sources where status = 'connected' and next_poll_at <= ${now} order by next_poll_at limit ${limit}`;
    return rows.map(r => ({ userId: r.user_id as string, source: this.source(r) }));
  }
  async dueRewrites(now: string, limit: number) {
    return (await this.sql`select user_id from public.taste_state where next_rewrite_at <= ${now} order by next_rewrite_at limit ${limit}`).map(r => r.user_id as string);
  }
  async deleteAll(u: string) {
    await this.sql.begin(async tx => {
      await tx`delete from public.taste_versions where user_id = ${u}`;
      await tx`delete from public.taste_signals where user_id = ${u}`;
      await tx`delete from public.taste_sources where user_id = ${u}`;
      await tx`delete from public.taste_state where user_id = ${u}`;
    });
  }
}
