/** Postgres-backed store. Startup loads every table into the engine's working state; each save() diffs the state
 *  against what was last written and persists only changed rows, in one transaction, in order.
 *
 *  Single writer: one API process owns the state (see docs/DECISIONS.md #5). Clients read through RLS; they never
 *  write. Flushes are serialized and coalesced, so a burst of saves becomes one transaction. A failed flush keeps the
 *  old snapshot, so the next save retries the same rows. */
import postgres, { type Sql } from 'postgres';
import type { Block, Report, State, Store, StoredImage, User, Weekday } from '../engine/types.ts';
import { proactiveDefaults } from '../engine/util.ts';
import { nameProblem } from '../engine/names.ts';

type Row = Record<string, unknown>;
interface TableSpec { name: string; key: string[]; json?: string[] }
// Insert/upsert order respects foreign keys; deletes run in reverse.
const TABLES: TableSpec[] = [
  { name: 'profiles', key: ['id'] },
  { name: 'places', key: ['id'] },
  { name: 'friendships', key: ['user_id', 'friend_id'] },
  { name: 'friend_requests', key: ['id'] },
  { name: 'blocks', key: ['blocker_id', 'blocked_id'] },
  { name: 'reports', key: ['id'] },
  { name: 'private_context', key: ['user_id'], json: ['context', 'temporary', 'pending_memory', 'proactive', 'hidden_matches', 'notify'] },
  { name: 'busy_blocks', key: ['id'] },
  { name: 'companions', key: ['user_id'] },
  { name: 'user_items', key: ['user_id', 'item_id'] },
  { name: 'takes', key: ['id'] },
  { name: 'take_likes', key: ['take_id', 'user_id'] },
  { name: 'take_comments', key: ['id'] },
  { name: 'saves', key: ['user_id', 'place_id'] },
  { name: 'plans', key: ['id'] },
  { name: 'plan_participants', key: ['plan_id', 'user_id'] },
  { name: 'plan_private', key: ['plan_id'], json: ['data'] },
  { name: 'chat_threads', key: ['user_id', 'plan_id'] },
  { name: 'chat_messages', key: ['id'], json: ['extra'] },
  { name: 'server_state', key: ['key'], json: ['value'] },
];
// Engine state with no per-user owner; kept as JSON in server_state.
const SERVER_KEYS = ['opportunities', 'proactiveNotifications', 'negotiations', 'facts', 'googleIds', 'googleIdsRule'] as const;
// Fields of a plan that have their own columns or tables; everything else goes to plan_private.
const PLAN_COLUMNS = new Set(['id', 'hostId', 'title', 'state', 'revision', 'invitedOnce', 'participants', 'rsvps']);

const iso = (v: unknown) => v instanceof Date ? v.toISOString() : v == null ? undefined : String(v);
const num = (v: unknown) => v == null ? undefined : Number(v);
const hhmm = (v: unknown) => String(v).slice(0, 5);
const keyOf = (spec: TableSpec, row: Row) => spec.key.map(k => String(row[k])).join('\u0000');

/** State → rows per table. The inverse of load(). */
export function toRows(d: State): Map<string, Map<string, Row>> {
  const out = new Map<string, Map<string, Row>>(TABLES.map(t => [t.name, new Map()]));
  const put = (table: string, row: Row) => { const spec = TABLES.find(t => t.name === table)!; out.get(table)!.set(keyOf(spec, row), row); };
  const users = Object.values(d.users);
  for (const u of users) {
    put('profiles', { id: u.id, name: u.name, area: u.area || '', color: u.color || 'purple', fictional: !!u.fictional, onboarded: !!u.onboarded, avatar_version: u.avatarVersion || null });
    put('private_context', { user_id: u.id, context: u.private, temporary: u.temporary || {}, pending_memory: u.pendingMemory || null, proactive: u.proactive,
      last_query: u.lastQuery || null, hidden_matches: u.hiddenMatches || {}, notify: u.notify || {} });
    for (const f of u.friends) if (d.users[f]) put('friendships', { user_id: u.id, friend_id: f });
    if (u.companion) { const c = u.companion; put('companions', { user_id: u.id, name: c.name, species: c.species, color: c.color, accent: c.accent, accessory: c.accessory, background: c.background }); }
    for (const o of u.items || []) if (!d.items || d.items[o.itemId]) put('user_items', { user_id: u.id, item_id: o.itemId, source: o.source, detail: o.detail, earned_at: o.earnedAt });
    for (const b of u.calendar || []) put('busy_blocks', { id: b.id, user_id: u.id, date: b.date, start_time: b.start, end_time: b.end, title: b.title });
    for (const placeId of u.saved) if (d.places[placeId]) put('saves', { user_id: u.id, place_id: placeId, saved_at: u.savedAt?.[placeId] || d.createdAt || '2026-01-01T00:00:00.000Z' });
    for (const m of u.chat) put('chat_messages', messageRow(u.id, null, m));
    for (const [planId, t] of Object.entries(u.threads || {})) {
      if (!d.plans.some(p => p.id === planId)) continue;
      put('chat_threads', { user_id: u.id, plan_id: planId, created_at: t.createdAt });
      for (const m of t.messages) put('chat_messages', messageRow(u.id, planId, m));
    }
  }
  for (const p of Object.values(d.places)) put('places', { id: p.id, name: p.name, category: p.category || '', area: p.area || '', address: p.address || '', tags: p.tags || [],
    source: p.source ?? null, osm_url: p.osmUrl ?? null, hours: p.hours ?? null, price: p.price ?? null, distance: p.distance ?? null, lat: p.lat ?? null, lon: p.lon ?? null, provenance: p.provenance || '' });
  for (const r of d.requests) put('friend_requests', { id: r.id, from_id: r.from, to_id: r.to, created_at: r.createdAt || d.createdAt || '2026-01-01T00:00:00.000Z', via: r.via ?? null });
  for (const b of d.blocks || []) put('blocks', { blocker_id: b.by, blocked_id: b.target, created_at: b.at });
  for (const r of d.reports || []) put('reports', { id: r.id, reporter_id: r.by, target_type: r.targetType, target_id: r.targetId, target_user_id: r.targetUserId, reason: r.reason, created_at: r.at });
  for (const r of d.reviews) {
    if (!d.users[r.userId] || !d.places[r.placeId]) continue;
    put('takes', { id: r.id, user_id: r.userId, place_id: r.placeId, quote: r.quote, rating: r.rating, tags: r.tags || [], date: r.date, synthetic: !!r.synthetic, photo_version: r.photoVersion || null, plan_id: r.planId || null });
    for (const liker of r.likes || []) if (d.users[liker]) put('take_likes', { take_id: r.id, user_id: liker });
    for (const c of r.comments || []) if (d.users[c.userId]) put('take_comments', { id: c.id, take_id: r.id, user_id: c.userId, text: c.text, at: c.at });
  }
  for (const p of d.plans) {
    put('plans', { id: p.id, host_id: p.hostId, title: p.title, state: p.state, revision: p.revision, invited_once: !!p.invitedOnce,
      date: p.option?.date || null, time: p.option?.time || null, place_id: p.option?.place?.id && d.places[p.option.place.id] ? p.option.place.id : null, created_at: p.createdAt });
    for (const u of p.participants) put('plan_participants', { plan_id: p.id, user_id: u, rsvp: p.rsvps[u] || null });
    put('plan_private', { plan_id: p.id, data: Object.fromEntries(Object.entries(p).filter(([k]) => !PLAN_COLUMNS.has(k))) });
  }
  for (const key of SERVER_KEYS) if (d[key] !== undefined) put('server_state', { key, value: d[key] });
  return out;
}
function messageRow(userId: string, planId: string | null, m: User['chat'][number]): Row {
  const { id, role, text, at, ...extra } = m;
  return { id, user_id: userId, plan_id: planId, role, text: String(text ?? ''), extra, at };
}

export class PgStore implements Store {
  data!: State;
  listeners = new Set<(revision: number) => void>();
  sql: Sql;
  private written = new Map<string, Map<string, string>>();
  private flushing: Promise<void> = Promise.resolve();
  private queued = false;
  private media = new Map<string, StoredImage | null>();

  constructor(url = process.env.DATABASE_URL) {
    if (!url) throw new Error('DATABASE_URL is not set. See .env.example.');
    // Dates and times stay strings; the engine works in YYYY-MM-DD and HH:MM.
    this.sql = postgres(url, { max: 4, onnotice: () => {}, types: { date: { to: 1082, from: [1082], serialize: (x: string) => x, parse: (x: string) => x } } });
  }

  static async open(url?: string) { const store = new PgStore(url); await store.load(); return store; }

  async load() {
    const sql = this.sql;
    const [profiles, contexts, friendships, requests, blocks, reports, busy, places, takes, likes, comments, saves, plans, participants, privates, threads, messages, server, companions, items, owned] = await Promise.all([
      sql`select * from public.profiles`, sql`select * from public.private_context`, sql`select * from public.friendships`,
      sql`select * from public.friend_requests`, sql`select * from public.blocks`, sql`select * from public.reports`,
      sql`select id, user_id, date, start_time::text, end_time::text, title from public.busy_blocks order by date, start_time`,
      sql`select * from public.places`, sql`select * from public.takes order by created_at, id`, sql`select * from public.take_likes`,
      sql`select * from public.take_comments order by at`, sql`select * from public.saves order by saved_at`,
      sql`select * from public.plans order by created_at, id`, sql`select * from public.plan_participants`, sql`select * from public.plan_private`,
      sql`select * from public.chat_threads`, sql`select * from public.chat_messages order by seq`, sql`select * from public.server_state`,
      sql`select * from public.companions`, sql`select * from public.items`, sql`select * from public.user_items order by earned_at, item_id`,
    ]);
    const d: State = { version: 1, revision: 1, users: Object.create(null), places: Object.create(null), reviews: [], plans: [], facts: Object.create(null),
      requests: [], opportunities: [], blocks: [], reports: [], activity: [] };
    const ctx = new Map(contexts.map(c => [c.user_id as string, c]));
    for (const p of profiles) d.users[p.id] = userFrom(p, ctx.get(p.id));
    for (const f of friendships) d.users[f.user_id]?.friends.push(f.friend_id);
    d.items = Object.fromEntries(items.map(i => [i.id, { id: i.id, kind: i.kind, name: i.name, tier: i.tier, rarity: i.rarity, price: i.price, howEarned: i.how_earned,
      art: i.art, sort: i.sort, startsAt: iso(i.starts_at) ?? null, endsAt: iso(i.ends_at) ?? null, seasonal: !!i.seasonal }]));
    for (const c of companions) if (d.users[c.user_id]) d.users[c.user_id].companion = { name: c.name, species: c.species, color: c.color, accent: c.accent, accessory: c.accessory, background: c.background };
    for (const o of owned) if (d.users[o.user_id]) (d.users[o.user_id].items ||= []).push({ itemId: o.item_id, source: o.source, detail: o.detail, earnedAt: iso(o.earned_at)! });
    for (const r of requests) d.requests.push({ id: r.id, from: r.from_id, to: r.to_id, createdAt: iso(r.created_at), ...(r.via ? { via: r.via } : {}) });
    for (const b of blocks) d.blocks!.push({ by: b.blocker_id, target: b.blocked_id, at: iso(b.created_at)! });
    for (const r of reports) d.reports!.push({ id: r.id, by: r.reporter_id, targetType: r.target_type, targetId: r.target_id, targetUserId: r.target_user_id, reason: r.reason, at: iso(r.created_at)! });
    for (const b of busy) (d.users[b.user_id].calendar ||= []).push({ id: b.id, date: b.date, start: hhmm(b.start_time), end: hhmm(b.end_time), title: b.title });
    for (const p of places) d.places[p.id] = { id: p.id, name: p.name, category: p.category, area: p.area, address: p.address, tags: p.tags, source: p.source,
      ...(p.osm_url != null && { osmUrl: p.osm_url }), hours: p.hours, price: p.price == null ? null : Number(p.price),
      ...(p.distance != null && { distance: Number(p.distance) }), ...(p.lat != null && { lat: p.lat, lon: p.lon }), provenance: p.provenance };
    const likesBy = group(likes, 'take_id'), commentsBy = group(comments, 'take_id');
    for (const t of takes) d.reviews.push({ id: t.id, userId: t.user_id, placeId: t.place_id, quote: t.quote, rating: Number(t.rating), tags: t.tags, date: t.date,
      synthetic: t.synthetic, likes: (likesBy.get(t.id) || []).map(l => l.user_id), photoVersion: t.photo_version, ...(t.plan_id && { planId: t.plan_id }),
      ...(commentsBy.has(t.id) && { comments: commentsBy.get(t.id)!.map(c => ({ id: c.id, userId: c.user_id, text: c.text, at: iso(c.at)! })) }) });
    for (const s of saves) {
      const u = d.users[s.user_id]; if (!u) continue;
      u.saved.push(s.place_id); (u.savedAt ||= {})[s.place_id] = iso(s.saved_at)!;
      d.activity!.push({ type: 'save', userId: s.user_id, placeId: s.place_id, at: iso(s.saved_at)! });
    }
    const partsBy = group(participants, 'plan_id'), privateBy = new Map(privates.map(p => [p.plan_id as string, p.data]));
    for (const p of plans) {
      const members = partsBy.get(p.id) || [];
      // The host is always first, as the engine creates plans.
      const order = [p.host_id, ...members.map(m => m.user_id).filter(u => u !== p.host_id)];
      d.plans.push({ ...(privateBy.get(p.id) || {}), id: p.id, hostId: p.host_id, title: p.title, state: p.state, revision: p.revision, invitedOnce: p.invited_once,
        participants: order.filter(u => members.some(m => m.user_id === u)),
        rsvps: Object.fromEntries(members.filter(m => m.rsvp).map(m => [m.user_id, m.rsvp])) });
    }
    const threadMsgs = new Map<string, Row[]>();
    for (const m of messages) {
      const message = { id: m.id, role: m.role, text: m.text, at: iso(m.at)!, ...m.extra };
      if (!m.plan_id) d.users[m.user_id]?.chat.push(message);
      else { const k = `${m.user_id}:${m.plan_id}`; if (!threadMsgs.has(k)) threadMsgs.set(k, []); threadMsgs.get(k)!.push(message); }
    }
    for (const t of threads) {
      const u = d.users[t.user_id]; if (!u) continue;
      (u.threads ||= {})[t.plan_id] = { createdAt: iso(t.created_at)!, messages: (threadMsgs.get(`${t.user_id}:${t.plan_id}`) || []) as any };
    }
    for (const s of server) (d as any)[s.key] = s.key === 'facts' ? Object.assign(Object.create(null), s.value) : s.value;
    // A restart must never leave an abandoned negotiation spinning forever.
    for (const plan of d.plans) if (plan.state === 'negotiating') { plan.state = 'needs_decision'; plan.issue = 'Planning was interrupted. Retry to continue.'; }
    this.data = d;
    this.written = snapshot(toRows(d));
    // Persist the interrupted-negotiation fix.
    this.save();
    await this.idle();
  }

  /** Bring a user who signed up since startup into the working state. Returns false when no profile exists. */
  /** Accounts being deleted: a request still carrying their session must not load them back in. */
  gone = new Set<string>();
  async ensureUser(id: string): Promise<boolean> {
    if (this.gone.has(id)) return false;
    if (this.data.users[id]) return true;
    const [p] = await this.sql`select * from public.profiles where id = ${id}`;
    if (!p) return false;
    const [c] = await this.sql`select * from public.private_context where user_id = ${id}`;
    if (this.data.users[id]) return true; // another request loaded it meanwhile
    const u = userFrom(p, c);
    this.data.users[id] = u;
    // Mark as written so the first save doesn't rewrite rows that are already there.
    const rows = toRows({ ...this.data, users: { [id]: u }, places: {}, reviews: [], plans: [], requests: [], blocks: [], reports: [] } as State);
    for (const [table, map] of rows) for (const [k, row] of map) if (table !== 'server_state') this.written.get(table)!.set(k, canonical(row));
    // Names from Apple/Google sign-up go through the same filter as typed names (after the snapshot, so it's written).
    if (nameProblem(u.name, { max: 40 }) !== null) { u.name = 'New friend'; this.save(); }
    return true;
  }

  /** Replace the whole working state and write all of it (seeding). Existing rows with the same keys are updated. */
  async replaceAll(state: State) {
    this.data = state;
    this.written = new Map(TABLES.map(t => [t.name, new Map()]));
    this.save();
    await this.idle();
  }

  save() {
    this.data.revision++;
    for (const listener of this.listeners) listener(this.data.revision);
    if (this.queued) return;
    this.queued = true;
    this.flushing = this.flushing.then(() => { this.queued = false; return this.flush(); }).catch(error => console.error('[store] flush failed; will retry on next save:', error));
  }
  /** Resolves once every save so far has been written (tests and graceful shutdown). */
  async idle() { while (this.queued) await this.flushing; await this.flushing; }

  private async flush() {
    const next = toRows(this.data), nextSnap = snapshot(next);
    const ops: { spec: TableSpec; upserts: Row[]; deletes: Row[] }[] = [];
    for (const spec of TABLES) {
      const before = this.written.get(spec.name) || new Map(), after = nextSnap.get(spec.name)!, rows = next.get(spec.name)!;
      const upserts = [...after].filter(([k, json]) => before.get(k) !== json).map(([k]) => rows.get(k)!);
      const deletes = [...before.keys()].filter(k => !after.has(k)).map(k => Object.fromEntries(spec.key.map((col, i) => [col, k.split('\u0000')[i]])));
      if (upserts.length || deletes.length) ops.push({ spec, upserts, deletes });
    }
    if (!ops.length) return;
    await this.sql.begin(async tx => {
      for (const { spec, deletes } of [...ops].reverse()) {
        // Table and column names come from TABLES above, never from data; values are always parameters.
        if (spec.key.length === 1) {
          for (const chunk of chunks(deletes, 500)) await tx`delete from ${tx('public.' + spec.name)} where ${tx(spec.key[0])} in ${tx(chunk.map(r => r[spec.key[0]] as string))}`;
        } else {
          const where = spec.key.map((k, i) => `"${k}" = $${i + 1}`).join(' and ');
          for (const r of deletes) await tx.unsafe(`delete from public."${spec.name}" where ${where}`, spec.key.map(k => r[k] as string));
        }
      }
      for (const { spec, upserts } of ops) for (const chunk of chunks(upserts, 500)) {
        const cols = Object.keys(chunk[0]);
        const values = chunk.map(r => Object.fromEntries(cols.map(c => [c, spec.json?.includes(c) ? (r[c] == null ? null : tx.json(r[c] as any)) : r[c]])));
        const updates = cols.filter(c => !spec.key.includes(c));
        const conflict = tx.unsafe(spec.key.map(k => `"${k}"`).join(', '));
        if (updates.length) await tx`insert into ${tx('public.' + spec.name)} ${tx(values as any, cols)} on conflict (${conflict}) do update set ${tx.unsafe(updates.map(c => `"${c}" = excluded."${c}"`).join(', '))}`;
        else await tx`insert into ${tx('public.' + spec.name)} ${tx(values as any, cols)} on conflict (${conflict}) do nothing`;
      }
    });
    this.written = nextSnap;
  }

  // Media: avatars and review photos. Cached in memory after first read; writes go straight to the database.
  private mediaKey = (kind: string, id: string) => `${kind}:${id}`;
  private putMedia(kind: 'avatar' | 'review_photo', id: string, type: string, data: Buffer) {
    this.media.set(this.mediaKey(kind, id), { type, data });
    this.sql`insert into public.media (kind, id, type, data) values (${kind}, ${id}, ${type}, ${data}) on conflict (kind, id) do update set type = excluded.type, data = excluded.data`.catch(e => console.error('[store] media write failed:', e));
  }
  private dropMedia(kind: 'avatar' | 'review_photo', id: string) {
    this.media.set(this.mediaKey(kind, id), null);
    this.sql`delete from public.media where kind = ${kind} and id = ${id}`.catch(e => console.error('[store] media delete failed:', e));
  }
  /** Media are read lazily (they're large); call before avatar()/reviewPhoto() when not yet cached. */
  async loadMedia(kind: 'avatar' | 'review_photo', id: string) {
    const key = this.mediaKey(kind, id);
    if (!this.media.has(key)) { const [m] = await this.sql`select type, data from public.media where kind = ${kind} and id = ${id}`; this.media.set(key, m ? { type: m.type, data: Buffer.from(m.data) } : null); }
    return this.media.get(key) || null;
  }
  setAvatar(userId: string, type: string, data: Buffer) { this.putMedia('avatar', userId, type, data); }
  avatar(userId: string) { return this.media.get(this.mediaKey('avatar', userId)) || null; }
  removeAvatar(userId: string) { this.dropMedia('avatar', userId); }
  setReviewPhoto(reviewId: string, type: string, data: Buffer) { this.putMedia('review_photo', reviewId, type, data); }
  reviewPhoto(reviewId: string) { return this.media.get(this.mediaKey('review_photo', reviewId)) || null; }
  removeReviewPhoto(reviewId: string) { this.dropMedia('review_photo', reviewId); }

  async close() { await this.idle(); await this.sql.end({ timeout: 5 }); }
}

function userFrom(p: Row, c: Row | undefined): User {
  const context = (c?.context || {}) as Record<string, unknown>;
  return {
    id: p.id as string, name: p.name as string, area: p.area as string, color: p.color as string, fictional: !!p.fictional, onboarded: !!p.onboarded,
    avatarVersion: (p.avatar_version as string) || null, friends: [], saved: [], chat: [],
    private: { budget: 25, dietary: '', preferences: '', interests: '', start: '18:00', end: '23:00', energy: 'medium', days: ['Friday', 'Saturday', 'Sunday'] as Weekday[], memories: [], ...context } as User['private'],
    temporary: (c?.temporary as User['temporary']) || {}, pendingMemory: (c?.pending_memory as User['pendingMemory']) || null,
    proactive: { ...proactiveDefaults(), ...((c?.proactive as object) || {}) },
    ...(c?.last_query ? { lastQuery: c.last_query as string } : {}), hiddenMatches: (c?.hidden_matches as Record<string, number>) || {},
    ...(c?.notify && Object.keys(c.notify as object).length ? { notify: c.notify as User['notify'] } : {}),
  };
}
const group = (rows: Row[], key: string) => { const m = new Map<string, Row[]>(); for (const r of rows) { const k = r[key] as string; if (!m.has(k)) m.set(k, []); m.get(k)!.push(r); } return m; };
/** JSON with object keys sorted. jsonb stores keys in its own order, so plain JSON.stringify of a reloaded row would
 *  differ from the engine's copy and every row would look changed on the first save after a restart. */
export const canonical = (value: unknown): string => JSON.stringify(value, (_, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v);
const snapshot = (rows: Map<string, Map<string, Row>>) => new Map([...rows].map(([t, m]) => [t, new Map([...m].map(([k, r]) => [k, canonical(r)]))]));
const chunks = <T>(items: T[], size: number) => Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, i * size + size));
export type { Block, Report };
