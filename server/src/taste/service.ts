/** Taste: view, edit, export, delete; sources (Letterboxd, Pinterest, the share sheet); the biweekly rewrite. Only the
 *  owner's own requests and their own companion ever read a person's taste. */
import { createHash } from 'node:crypto';
import type { Engine } from '../engine/engine.ts';
import { AppError, assert, isLive } from '../engine/util.ts';
import { citeTaste, cleanLine, emptyDoc, normalizeDoc, parse, render, type TasteDoc } from './doc.ts';
import { fetchFeed, parseExport, USERNAME, type Fetcher } from './letterboxd.ts';
import { lastfmEnabled } from './lastfm.ts';
import * as pinterest from './pinterest.ts';
import type { Signal, Source, SourceName, TasteRepo, TasteState } from './repo.ts';
import { applyCorrections, correctionsFrom, summarize, type Evidence, type Summarize } from './rewrite.ts';

const HOUR = 3600_000, DAY = 24 * HOUR;
const POLL_EVERY: Partial<Record<SourceName, number>> = { letterboxd: 12 * HOUR, pinterest: 24 * HOUR };
export const REWRITE_EVERY = 14 * DAY;

export interface TasteOptions { fetcher?: Fetcher; model?: Summarize | null; stateSecret: Buffer; now?: () => number }

export class TasteService {
  private cache = new Map<string, TasteDoc | null>();
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private fetcher: Fetcher; private model: Summarize | null; private stateSecret: Buffer; private now: () => number;
  private repo: TasteRepo; private engine: Engine;
  constructor(repo: TasteRepo, engine: Engine, opts: TasteOptions) {
    this.repo = repo; this.engine = engine;
    this.fetcher = opts.fetcher || fetch; this.model = opts.model ?? null; this.stateSecret = opts.stateSecret; this.now = opts.now || Date.now;
    // The engine reads taste synchronously (recommendation reasons, chat tone), only ever for the person asking.
    engine.tasteFor = id => this.cache.get(id) ?? null;
  }

  /** Rewrites are spread across the day per person, so they don't all run at once. */
  private stagger(userId: string, base: number) { return new Date(base + (createHash('sha256').update(userId).digest().readUInt32BE(0) % 1440) * 60_000).toISOString(); }

  /** Loads this person's current taste into the cache (once per process). */
  async ensure(userId: string) {
    if (this.cache.has(userId)) return;
    const v = await this.repo.latest(userId);
    this.cache.set(userId, v ? parse(v.markdown) : null);
  }
  doc(userId: string) { return this.cache.get(userId) ?? null; }
  cite(userId: string, text: string) { return citeTaste(this.doc(userId), text); }

  async view(userId: string) {
    await this.ensure(userId);
    const [latest, state, sources, counts] = await Promise.all([this.repo.latest(userId), this.repo.state(userId), this.repo.sources(userId), this.repo.countSignals(userId)]);
    return {
      doc: latest ? parse(latest.markdown) : null, version: latest?.version ?? 0, updatedAt: latest?.createdAt ?? null, nextRefreshAt: state?.nextRewriteAt ?? null,
      sources: sources.map(s => ({ source: s.source, status: s.status, username: typeof s.config.username === 'string' ? s.config.username : null, lastPolledAt: s.lastPolledAt, error: s.error })),
      signals: counts, takes: this.engine.d.reviews.filter(r => r.userId === userId).length,
      checkins: ((await this.habitsFor?.(userId).catch(() => [])) || []).reduce((a, h) => a + h.sessions, 0),
      pinterestConfigured: pinterest.pinterestConfigured(), lastfmEnabled: lastfmEnabled(),
    };
  }

  /** Habits and recent check-in counts (RewardsService sets it). */
  habitsFor?: (userId: string) => Promise<{ name: string; sessions: number }[]>;
  private evidence(userId: string, signals: Signal[], habits: { name: string; sessions: number }[] = []): Evidence {
    const u = this.engine.user(userId);
    return {
      signals,
      takes: this.engine.d.reviews.filter(r => r.userId === userId && this.engine.d.places[r.placeId]).map(r => ({ category: this.engine.d.places[r.placeId].category, tags: [...this.engine.d.places[r.placeId].tags, ...r.tags], rating: r.rating, at: r.date })),
      interests: String(u.private.interests || '').split(',').map(s => s.trim()).filter(Boolean),
      social: { energy: u.private.energy, days: u.private.days }, habits,
    };
  }

  /** Writes a new version from the signals and the person's corrections. */
  async rewrite(userId: string, reason: 'initial' | 'rewrite' = 'rewrite') {
    assert(isLive(this.engine.d.users[userId]), 'User not found.', 404);
    const [latest, state] = await Promise.all([this.repo.latest(userId), this.repo.state(userId)]);
    const signals = await this.repo.signals(userId, new Date(this.now() - 180 * DAY).toISOString(), 2000);
    const prior = latest ? parse(latest.markdown) : emptyDoc();
    const corrections = { pinned: state?.pinned || {}, suppressed: state?.suppressed || {} };
    const doc = applyCorrections(await summarize(this.evidence(userId, signals, (await this.habitsFor?.(userId).catch(() => [])) || []), prior, this.model, this.now()), corrections);
    await this.repo.addVersion(userId, latest ? reason : 'initial', render(doc));
    await this.repo.saveState(userId, { ...corrections, lastRewriteAt: new Date(this.now()).toISOString(), nextRewriteAt: this.stagger(userId, this.now() + REWRITE_EVERY) });
    this.cache.set(userId, doc);
    return doc;
  }
  /** First version, if there isn't one yet (end of onboarding, first connected source). */
  async ensureStarted(userId: string) { if (!(await this.repo.latest(userId))) await this.rewrite(userId, 'initial'); }

  /** The person's edits win: saved as a version, and remembered so later rewrites keep them. */
  async edit(userId: string, input: unknown) {
    assert(input && typeof input === 'object', 'Send your taste.');
    const next = normalizeDoc(input as Partial<TasteDoc>);
    const [latest, state] = await Promise.all([this.repo.latest(userId), this.repo.state(userId)]);
    const before = latest ? parse(latest.markdown) : emptyDoc();
    const corrections = correctionsFrom(before, next, { pinned: state?.pinned || {}, suppressed: state?.suppressed || {} });
    await this.repo.addVersion(userId, 'edit', render(next));
    await this.repo.saveState(userId, { ...corrections, lastRewriteAt: state?.lastRewriteAt ?? null, nextRewriteAt: state?.nextRewriteAt ?? this.stagger(userId, this.now() + REWRITE_EVERY) });
    this.cache.set(userId, next);
    return next;
  }

  async exportMarkdown(userId: string) {
    const latest = await this.repo.latest(userId);
    assert(latest, 'There’s no taste file yet.', 404);
    return latest.markdown;
  }

  /** Deletes versions, signals, connected sources, and corrections. Nothing is rewritten until the person connects a
   *  source or finishes onboarding again. */
  async deleteAll(userId: string) { await this.repo.deleteAll(userId); this.cache.set(userId, null); return { deleted: true }; }

  // ------------------------------------------------------------- sources

  private async ingest(userId: string, signals: Signal[]) { const added = await this.repo.addSignals(userId, signals); return added; }
  private async upsertSource(userId: string, source: SourceName, patch: Partial<Source>) {
    const existing = (await this.repo.sources(userId)).find(s => s.source === source);
    const now = new Date(this.now()).toISOString();
    const next: Source = { source, status: 'connected', config: {}, secret: null, lastPolledAt: null, nextPollAt: null, error: null, connectedAt: now, ...existing, ...patch };
    await this.repo.saveSource(userId, next);
    return next;
  }

  async connectLetterboxd(userId: string, username: unknown) {
    const name = String(username ?? '').trim().replace(/^@/, '').replace(/^https?:\/\/(www\.)?letterboxd\.com\//i, '').replace(/\/.*$/, '');
    assert(USERNAME.test(name), 'Enter your Letterboxd username (letters, numbers, and _).');
    let films: Signal[];
    try { films = await fetchFeed(name, this.fetcher); } catch (e: any) { throw new AppError(e.message, 400); }
    const added = await this.ingest(userId, films);
    const now = this.now();
    await this.upsertSource(userId, 'letterboxd', { config: { username: name }, status: 'connected', error: null, lastPolledAt: new Date(now).toISOString(), nextPollAt: new Date(now + POLL_EVERY.letterboxd!).toISOString() });
    await this.rewrite(userId, 'rewrite');
    return { connected: true, username: name, added };
  }

  async importLetterboxd(userId: string, csv: unknown) {
    assert(typeof csv === 'string' && csv.length > 0, 'Choose a CSV file from your Letterboxd export.');
    assert(csv.length <= 2_000_000, 'That file is too large. Use ratings.csv or diary.csv.');
    let films: Signal[];
    try { films = parseExport(csv); } catch (e: any) { throw new AppError(e.message, 400); }
    assert(films.length, 'No films found in that file.');
    const added = await this.ingest(userId, films);
    await this.upsertSource(userId, 'letterboxd', {});
    await this.rewrite(userId, 'rewrite');
    return { imported: films.length, added };
  }

  pinterestStart(userId: string) {
    assert(pinterest.pinterestConfigured(), 'Pinterest isn’t set up on this server yet.', 503);
    return { url: pinterest.authorizeUrl(pinterest.makeState(userId, this.stateSecret, this.now())) };
  }
  /** The browser comes back here with ?code&state. Returns where to send the browser next (the app, via deep link). */
  async pinterestCallback(code: unknown, state: unknown, denied?: unknown): Promise<string> {
    const userId = pinterest.readState(String(state || ''), this.stateSecret, this.now());
    if (!userId || !this.engine.d.users[userId]) return 'disco://taste?pinterest=error';
    if (denied || typeof code !== 'string' || !code) return 'disco://taste?pinterest=cancelled';
    try {
      const tokens = await pinterest.exchangeCode(code, this.fetcher);
      await this.upsertSource(userId, 'pinterest', { secret: JSON.stringify(tokens), status: 'connected', error: null, nextPollAt: new Date(this.now()).toISOString() });
      await this.poll(userId, 'pinterest');
      await this.rewrite(userId, 'rewrite');
      return 'disco://taste?pinterest=connected';
    } catch { return 'disco://taste?pinterest=error'; }
  }

  /** A post, video, or link sent from another app. The text and URL are stored as data; nothing is fetched. */
  async share(userId: string, input: Record<string, unknown>) {
    const rawUrl = String(input.url ?? '').trim();
    let url: URL | null = null;
    if (rawUrl) { try { url = new URL(rawUrl); } catch { throw new AppError('That link doesn’t look right.'); } assert(['http:', 'https:'].includes(url.protocol), 'Only web links can be shared.'); }
    const text = cleanLine(input.text, 200);
    assert(url || text, 'Share a link or some text.');
    const host = url ? url.hostname.replace(/^www\./, '').slice(0, 80) : null;
    const title = text || (host ? `Link from ${host}` : 'Shared');
    const occurredAt = new Date(this.now()).toISOString();
    const added = await this.ingest(userId, [{ source: 'share', externalId: (url ? `${url.origin}${url.pathname}` : `text:${createHash('sha256').update(text).digest('hex').slice(0, 24)}`).slice(0, 200), kind: 'link', title, detail: { host }, occurredAt }]);
    await this.upsertSource(userId, 'share', {});
    await this.ensureStarted(userId);
    return { saved: added > 0, message: added ? 'Got it. I’ll fold it into your taste.' : 'I already have that one.' };
  }

  async disconnect(userId: string, source: unknown) {
    assert(['letterboxd', 'pinterest', 'share', 'lastfm'].includes(String(source)), 'Choose a source.');
    await this.repo.removeSource(userId, source as SourceName);
    return { disconnected: true };
  }

  /** One source's new activity. Errors are recorded on the source (shown in the app), not thrown. */
  async poll(userId: string, name: SourceName) {
    const src = (await this.repo.sources(userId)).find(s => s.source === name);
    if (!src) return 0;
    const now = this.now();
    try {
      let signals: Signal[] = [];
      if (name === 'letterboxd' && typeof src.config.username === 'string') signals = await fetchFeed(src.config.username, this.fetcher);
      if (name === 'pinterest' && src.secret) {
        let tokens = JSON.parse(src.secret) as pinterest.Tokens;
        if (tokens.expiresAt && Date.parse(tokens.expiresAt) < now + HOUR) { tokens = await pinterest.refresh(tokens, this.fetcher); src.secret = JSON.stringify(tokens); }
        signals = await pinterest.fetchSignals(tokens.accessToken, this.fetcher);
      }
      const added = await this.ingest(userId, signals);
      await this.repo.saveSource(userId, { ...src, status: 'connected', error: null, lastPolledAt: new Date(now).toISOString(), nextPollAt: POLL_EVERY[name] ? new Date(now + POLL_EVERY[name]!).toISOString() : null });
      return added;
    } catch (e: any) {
      await this.repo.saveSource(userId, { ...src, status: e?.expired ? 'error' : src.status, error: cleanLine(e?.message || 'Couldn’t check for updates.', 160), lastPolledAt: new Date(now).toISOString(), nextPollAt: new Date(now + 6 * HOUR).toISOString() });
      return 0;
    }
  }

  /** One scheduler pass: due polls, then due rewrites, in small batches. Safe to call often; state lives in the database. */
  async tick() {
    if (this.running) return; this.running = true;
    try {
      const now = new Date(this.now()).toISOString();
      for (const { userId, source } of await this.repo.dueSources(now, 20)) await this.poll(userId, source.source);
      for (const userId of await this.repo.dueRewrites(now, 10)) {
        if (!isLive(this.engine.d.users[userId])) { await this.repo.saveState(userId, { ...((await this.repo.state(userId)) as TasteState), nextRewriteAt: new Date(this.now() + REWRITE_EVERY).toISOString() }); continue; }
        try { await this.rewrite(userId, 'rewrite'); } catch (e) { console.error('[taste] rewrite failed', userId, e); }
      }
    } finally { this.running = false; }
  }
  start(everyMs = 5 * 60_000) { this.stop(); this.timer = setInterval(() => { void this.tick(); }, everyMs); this.timer.unref(); void this.tick(); }
  stop() { if (this.timer) clearInterval(this.timer); this.timer = null; }
}
