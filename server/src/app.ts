/** The Disco API. Same routes and guards as the original server.mjs, minus static files and password login: the app
 *  signs in with Supabase Auth and sends its access token. */
import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import type { Authenticate } from './auth.ts';
import type { TasteService } from './taste/service.ts';
import { Engine, AppError, assert, clean, validDate, validTime } from './engine/engine.ts';
import { providerStatus } from './engine/providers.ts';
import type { Plan, Store, StoredImage } from './engine/types.ts';

/** Fixed-window counters. Keys are user ids or socket addresses; the map is pruned so it cannot grow without bound. */
export function limiter(max: number, windowMs: number) {
  const hits = new Map<string, { since: number; count: number }>();
  const entry = (key: string) => { let h = hits.get(key); if (!h || Date.now() - h.since > windowMs) { if (hits.size > 10_000) hits.clear(); h = { since: Date.now(), count: 0 }; hits.set(key, h); } return h; };
  return { hit: (key: string) => ++entry(key).count <= max, blocked: (key: string) => entry(key).count >= max };
}
// A DNS-rebinding page reaches loopback under its own hostname; only names we serve are accepted.
const allowedHosts = () => new Set(['localhost', '127.0.0.1', '[::1]', ...(process.env.ALLOWED_HOSTS || '').split(',').map(h => h.trim().toLowerCase()).filter(Boolean)]);
// Extra browser origins allowed to call the API (exact match). Off by default; for the Expo web preview in development.
// Native apps send no Origin header.
const allowedOrigins = () => new Set((process.env.ALLOWED_ORIGINS || '').split(',').map(o => o.trim()).filter(Boolean));
// Routes that can reach a paid model or search provider.
const modelRoutes = new Set(['/api/chat', '/api/adventure-draft', '/api/facts', '/api/plans', '/api/plans/revise']);
const MAX_STREAMS_PER_USER = 6;

const json = (res: ServerResponse, status: number, value: unknown) => { res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(value)); };
async function body(req: IncomingMessage, max = 24000): Promise<Record<string, any>> {
  let content = ''; for await (const chunk of req) { content += chunk; if (content.length > max) throw new AppError('Request too large.', 413); }
  let value: unknown;
  try { value = content ? JSON.parse(content) : {}; } catch { throw new AppError('Invalid JSON.'); }
  assert(value !== null && typeof value === 'object' && !Array.isArray(value), 'Send a JSON object.');
  return value as Record<string, any>;
}
function calendar(p: Plan) {
  const escape = (s: string) => String(s).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
  const date = p.option.date.replaceAll('-', ''), time = p.option.time.replace(':', '');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Disco//Friends//EN', 'BEGIN:VEVENT', `UID:${p.id}@disco.local`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')}`, `DTSTART;TZID=America/New_York:${date}T${time}00`, `DURATION:PT${p.option.activity ? 2 : 1}H`, `SUMMARY:${escape(p.title)}`, `LOCATION:${escape(p.option.place.name + ', ' + p.option.place.address)}`, `DESCRIPTION:${escape('Disco plan. No restaurant reservation has been made.' + (p.option.activity ? ' Second stop: ' + p.option.activity.name + '. Verify travel time before attending.' : ''))}`, 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
}
function rateLimiter(max: number, windowMs: number) {
  const windows = new Map<string, { since: number; count: number }>();
  return (key: string) => {
    const now = Date.now();
    if (windows.size > 500) for (const [k, w] of windows) if (now - w.since > windowMs) windows.delete(k);
    let w = windows.get(key); if (!w || now - w.since > windowMs) windows.set(key, w = { since: now, count: 0 });
    return ++w.count <= max;
  };
}
type MediaStore = Store & { loadMedia?: (kind: 'avatar' | 'review_photo', id: string) => Promise<StoredImage | null> };
const sendImage = (res: ServerResponse, image: StoredImage, cache: string) => { res.writeHead(200, { 'content-type': image.type, 'content-length': image.data.length, 'cache-control': cache }); res.end(image.data); };

export function createApp({ store, engine = new Engine(store), authenticate, taste }: { store: MediaStore; engine?: Engine; authenticate: Authenticate; taste?: TasteService }) {
  const factsLimit = rateLimiter(10, 60_000), mediaLimit = rateLimiter(60, 60_000), avatarLimit = rateLimiter(10, 60_000), socialLimit = rateLimiter(30, 60_000), streams = new Map<string, number>();
  const modelCalls = limiter(20, 60_000), writes = limiter(120, 60_000);
  const tasteImports = limiter(10, 24 * 3600_000), tasteShares = limiter(100, 24 * 3600_000), tasteCalls = limiter(30, 60_000);
  const server = http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
    try {
      assert(allowedHosts().has(String(req.headers.host || '').toLowerCase().replace(/:\d+$/, '')), 'Unrecognized host.', 421);
      const url = new URL(req.url || '/', `http://${req.headers.host}`);
      assert(url.pathname.startsWith('/api/'), 'Not found.', 404);
      const origin = req.headers.origin, extraOrigin = !!origin && allowedOrigins().has(origin);
      if (extraOrigin) { res.setHeader('Access-Control-Allow-Origin', origin!); res.setHeader('Vary', 'Origin'); }
      if (extraOrigin && req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Max-Age': '600' }); res.end(); return; }
      // Browsers other than the allowed dev origins can't drive writes; native apps send no Origin.
      if (req.method !== 'GET' && origin && !extraOrigin) throw new AppError('Cross-origin request rejected.', 403);
      if (url.pathname === '/api/health') return json(res, 200, { ok: true, ...providerStatus() });
      // Images can't carry the auth header, so these are public by URL: avatars by user id (the same faces friends see),
      // review photos only through a server-signed URL (see Engine.reviewPhotoUrl).
      if (url.pathname === '/api/review-photo' && req.method === 'GET') {
        const id = url.searchParams.get('id') || '', v = url.searchParams.get('v') || '';
        if (store.loadMedia && engine.d.reviews.some(r => r.id === id && r.photoVersion === v)) await store.loadMedia('review_photo', id);
        const photo = engine.signedReviewPhoto(id, v, url.searchParams.get('sig')); assert(photo, 'Not found.', 404);
        return sendImage(res, photo, 'private, max-age=86400');
      }
      if (url.pathname === '/api/avatar' && req.method === 'GET') {
        const id = url.searchParams.get('id') || '';
        if (store.loadMedia && engine.d.users[id]?.avatarVersion) await store.loadMedia('avatar', id);
        const avatar = store.avatar(id); assert(avatar, 'Not found.', 404);
        return sendImage(res, avatar, 'public, max-age=31536000, immutable');
      }
      // Pinterest sends the browser back here without a session; the signed state names the person.
      if (url.pathname === '/api/taste/pinterest/callback' && req.method === 'GET' && taste) {
        const next = await taste.pinterestCallback(url.searchParams.get('code'), url.searchParams.get('state'), url.searchParams.get('error'));
        res.writeHead(302, { location: next, 'cache-control': 'no-store' }); res.end(); return;
      }
      const token = req.headers.authorization?.replace(/^Bearer /, '');
      const id = await authenticate(token);
      const user = id ? engine.d.users[id] : undefined;
      // Seeded demo people are fictional and never act; their auth accounts are banned too.
      assert(id && user && !user.fictional, 'Please sign in again.', 401);
      if (taste) await taste.ensure(id);
      if (url.pathname.startsWith('/api/taste')) { assert(taste, 'Not found.', 404); assert(tasteCalls.hit(id), 'Too many taste changes at once. Try again in a minute.', 429); }
      if (url.pathname === '/api/events' && req.method === 'GET') {
        assert((streams.get(id) || 0) < MAX_STREAMS_PER_USER, 'Too many open live connections. Close another tab and retry.', 429);
        streams.set(id, (streams.get(id) || 0) + 1); res.on('close', () => { const n = (streams.get(id) || 1) - 1; if (n > 0) streams.set(id, n); else streams.delete(id); });
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive', 'x-accel-buffering': 'no' });
        const listener = (revision: number) => res.write(`data: ${JSON.stringify({ revision })}\n\n`); store.listeners.add(listener); listener(store.data.revision);
        // An expired or revoked session ends the stream; the app refreshes its token and reconnects.
        const heartbeat = setInterval(async () => { if ((await authenticate(token)) !== id) res.end(); else res.write(': keepalive\n\n'); }, 15000);
        res.on('close', () => { clearInterval(heartbeat); store.listeners.delete(listener); }); return;
      }
      if (req.method === 'POST') {
        assert(writes.hit(id), 'You’re going a little fast. Try again in a minute.', 429);
        assert(!modelRoutes.has(url.pathname) || modelCalls.hit(id), 'Your agent needs a short break. Try again in a minute.', 429);
      }
      if (req.method === 'GET') {
        if (url.pathname === '/api/state') {
          const lat = url.searchParams.get('lat'), lon = url.searchParams.get('lon');
          assert((lat === null) === (lon === null), 'Choose a valid location.');
          const origin = lat === null ? null : { lat: Number(lat), lon: Number(lon) };
          if (origin) assert(Number.isFinite(origin.lat) && Number.isFinite(origin.lon) && origin.lat >= -90 && origin.lat <= 90 && origin.lon >= -180 && origin.lon <= 180, 'Choose a valid location.');
          return json(res, 200, engine.state(id, origin));
        }
        if (url.pathname === '/api/profile') return json(res, 200, engine.profile(id, url.searchParams.get('id') || ''));
        if (url.pathname === '/api/invite') return json(res, 200, engine.invitePreview(id, url.searchParams.get('from') || ''));
        if (url.pathname === '/api/catalog') return json(res, 200, engine.catalog(id, url.searchParams.get('q') || ''));
        if (url.pathname === '/api/place') return json(res, 200, engine.place(id, url.searchParams.get('id') || ''));
        // Each lookup can be a paid Places call; the app keeps results for the session, so this only bites on abuse.
        if (url.pathname === '/api/place-media') { assert(mediaLimit(id), 'Too many photo lookups. Try again in a minute.', 429); return json(res, 200, await engine.placeMedia(url.searchParams.get('id') || '')); }
        if (url.pathname === '/api/quickrate') return json(res, 200, engine.quickPicks(id));
        if (url.pathname === '/api/recommend') return json(res, 200, engine.recommend(id, url.searchParams.get('q') || 'restaurants'));
        if (url.pathname === '/api/taste') return json(res, 200, await taste!.view(id));
        if (url.pathname === '/api/taste/export') {
          const md = await taste!.exportMarkdown(id);
          res.writeHead(200, { 'content-type': 'text/markdown; charset=utf-8', 'content-disposition': 'attachment; filename="taste.md"', 'cache-control': 'no-store' }); res.end(md); return;
        }
        if (url.pathname === '/api/calendar') {
          const p = engine.planFor(id, url.searchParams.get('id') || ''); assert(['confirmed', 'booked'].includes(p.state), 'Confirm the plan before adding it to your calendar.');
          res.writeHead(200, { 'content-type': 'text/calendar; charset=utf-8', 'content-disposition': 'attachment; filename="disco-plan.ics"' }); res.end(calendar(p)); return;
        }
      }
      assert(req.method === 'POST', 'Not found.', 404);
      const upload = ['/api/avatar', '/api/review-photo'].includes(url.pathname);
      if (upload) assert(avatarLimit(id), 'Too many photo uploads. Try again in a minute.', 429);
      if (['/api/friends', '/api/friends/remove', '/api/block', '/api/unblock', '/api/report'].includes(url.pathname)) assert(socialLimit(id), 'Too many changes at once. Try again in a minute.', 429);
      if (url.pathname === '/api/taste/letterboxd/import' || url.pathname === '/api/taste/letterboxd') assert(tasteImports.hit(id), 'That’s a lot of imports for one day. Try again tomorrow.', 429);
      if (url.pathname === '/api/taste/share') assert(tasteShares.hit(id), 'That’s a lot of shares for one day. Try again tomorrow.', 429);
      const limit = url.pathname === '/api/taste/letterboxd/import' ? 2_200_000 : url.pathname === '/api/review-photo' ? 600_000 : upload ? 300_000 : 24000;
      const input = await body(req, limit); let result: unknown = { ok: true };
      const target = typeof input.userId === 'string' ? input.userId : '';
      switch (url.pathname) {
        case '/api/logout': break; // Sessions live in Supabase Auth; the app signs out there.
        case '/api/chat': result = await engine.chat(id, input); break;
        case '/api/adventure-draft': result = await engine.adventureDraft(id, input); break;
        case '/api/settings': result = engine.settings(id, input); break;
        case '/api/calendar/block': result = engine.calendarBlock(id, input); break;
        case '/api/proactive/settings': result = engine.proactiveSettings(id, input); break;
        case '/api/proactive/respond': result = engine.respondProactive(id, input.opportunityId, input.response); break;
        case '/api/proactive/start': result = engine.startProactivePlan(id, input.opportunityId); break;
        case '/api/avatar': result = engine.setAvatar(id, input); break;
        case '/api/review-photo': result = engine.setReviewPhoto(id, input); break;
        case '/api/onboard': result = engine.onboard(id, input); break;
        case '/api/temporary/clear': user.temporary = {}; user.pendingMemory = null; store.save(); break;
        case '/api/memory': result = engine.memory(id, input); break;
        case '/api/reviews': result = engine.review(id, input); break;
        case '/api/reviews/delete': result = engine.deleteReview(id, input.reviewId); break;
        case '/api/items': result = engine.addItem(id, input); break;
        case '/api/save': result = engine.savePlace(id, input.placeId); break;
        case '/api/like': engine.like(id, input.reviewId); break;
        case '/api/comment': result = engine.comment(id, input.reviewId, input.text); break;
        case '/api/matches/dismiss': result = engine.dismissMatch(id, clean(input.placeId, 80)); break;
        case '/api/friends': result = engine.friendRequest(id, target, input.accept === true, input.decline === true); break;
        case '/api/friends/remove': result = engine.removeFriend(id, target); break;
        case '/api/block': result = engine.block(id, target); break;
        case '/api/unblock': result = engine.unblock(id, target); break;
        case '/api/report': result = engine.report(id, input); break;
        case '/api/companion': result = engine.setCompanion(id, input); break;
        case '/api/taste/start': await taste!.ensureStarted(id); result = await taste!.view(id); break;
        case '/api/taste/edit': await taste!.edit(id, input.doc); result = await taste!.view(id); break;
        case '/api/taste/delete': result = await taste!.deleteAll(id); break;
        case '/api/taste/letterboxd': result = await taste!.connectLetterboxd(id, input.username); break;
        case '/api/taste/letterboxd/import': result = await taste!.importLetterboxd(id, input.csv); break;
        case '/api/taste/pinterest/start': result = taste!.pinterestStart(id); break;
        case '/api/taste/share': result = await taste!.share(id, input); break;
        case '/api/taste/disconnect': result = await taste!.disconnect(id, input.source); break;
        case '/api/companion/equip': result = engine.equip(id, input.itemId); break;
        case '/api/facts': {
          assert(Object.hasOwn(store.data.places, String(input.placeId)), 'Place not found.', 404);
          // Each lookup can be a paid search-grounding call.
          assert(factsLimit(id), 'Too many detail checks. Try again in a minute.', 429);
          // Date and time reach the search prompt and the shared cache key, so only real values get through.
          const date = input.date || engine.state(id).defaultDate, time = input.time || '19:00';
          assert(validDate(date) && validTime(time), 'Choose a valid date and time.');
          result = await engine.facts(input.placeId, date, time); break;
        }
        case '/api/plans': result = engine.createPlan(id, input); break;
        case '/api/plans/approve': result = engine.approve(id, input.planId, input.revision); break;
        case '/api/plans/rsvp': result = engine.rsvp(id, input.planId, input.response); break;
        case '/api/plans/revise': result = engine.revise(id, input.planId, input); break;
        case '/api/plans/cancel': engine.cancel(id, input.planId); break;
        case '/api/plans/book': result = engine.book(id, input.planId); break;
        case '/api/plans/drop': result = engine.dropParticipant(id, input.planId, input.userId); break;
        case '/api/plans/rate': result = engine.rateNight(id, input.planId, input); break;
        default: throw new AppError('Not found.', 404);
      }
      json(res, 200, result);
    } catch (error: any) {
      if (!res.headersSent) json(res, error.status || 500, { error: error instanceof AppError ? error.message : 'Something went wrong. Please try again.' }); else res.end();
      if (!(error instanceof AppError)) console.error(error?.stack || error);
    }
  });
  return { server, store, engine };
}
