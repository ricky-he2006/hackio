/** The Disco API. Same routes and guards as the original server.mjs, minus static files and password login: the app
 *  signs in with Supabase Auth and sends its access token. */
import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import type { Authenticate } from './auth.ts';
import type { TasteService } from './taste/service.ts';
import type { CalendarService } from './calendar/service.ts';
import type { RewardsService } from './rewards/service.ts';
import { Engine, AppError, assert, clean, validDate, validTime } from './engine/engine.ts';
import { providerStatus } from './engine/providers.ts';
import type { Plan, Store, StoredImage } from './engine/types.ts';
import type { NotifyService } from './notify/service.ts';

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
function icsFile(p: Plan) {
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
const publicUrl = () => (process.env.PUBLIC_URL || `http://127.0.0.1:${process.env.PORT || 3000}`).replace(/\/$/, '');
async function readText(req: IncomingMessage, max: number) { let t = ''; for await (const c of req) { t += c; if (t.length > max) throw new AppError('Request too large.', 413); } return t; }
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
function page(res: ServerResponse, html: string) {
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'", 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex' });
  res.end(html);
}
/** The guest RSVP page: what the invite says, and two buttons. No scripts, no tracking, nothing about anyone else. */
function rsvpHtml(v: ReturnType<Engine['guestView']>, token: string) {
  const shell = (body: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Disco invitation</title>
<style>body{margin:0;background:#FFFDF7;color:#1D1A2F;font:16px/1.45 -apple-system,system-ui,sans-serif}main{max-width:420px;margin:0 auto;padding:32px 20px}
.card{border:2px solid #1D1A2F;border-radius:16px;background:#fff;box-shadow:4px 4px 0 #1D1A2F;padding:18px}h1{font-size:26px;line-height:1.15;margin:0 0 8px}p{margin:6px 0;color:#4A4558}
.row{display:flex;gap:10px;margin-top:18px}button{flex:1;height:50px;border:2px solid #1D1A2F;border-radius:14px;font:700 17px system-ui;background:#fff;color:#1D1A2F}button.in{background:#B79CFF;box-shadow:3px 3px 0 #1D1A2F}
.note{font-size:13px;margin-top:18px;color:#5E5873}</style></head><body><main>${body}</main></body></html>`;
  if (!v) return shell('<div class="card"><h1>This link isn’t valid</h1><p>Ask whoever sent it for a new one.</p></div>');
  const when = new Date(`${v.date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
  const [h, m] = v.time.split(':').map(Number), clock = `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'pm' : 'am'}`;
  const status = !v.open ? '<p><b>This plan was cancelled.</b></p>' : !v.sent ? '<p><b>This plan hasn’t been sent yet.</b> Check back once it is.</p>'
    : v.rsvp === 'in' ? '<p><b>You’re in.</b> You can change your answer below.</p>' : v.rsvp === 'out' ? '<p><b>You said you can’t make it.</b> You can change your answer below.</p>' : '';
  const buttons = v.open && v.sent ? `<form method="post" action="/rsvp/${esc(token)}" class="row"><button class="in" name="r" value="in">I’m in</button><button name="r" value="out">Can’t make it</button></form>` : '';
  return shell(`<div class="card"><p>Hi ${esc(v.name)}, ${esc(v.host)} invited you${v.others ? ` and ${v.others} other${v.others === 1 ? '' : 's'}` : ''}:</p><h1>${esc(v.title)}</h1>
<p>${esc(when)} at ${esc(clock)}</p><p>${esc(v.place)}${v.area ? `, ${esc(v.area)}` : ''}</p>${status}${buttons}
<p class="note">Sent with Disco. Your reply goes only to ${esc(v.host)}.</p></div>`);
}
type MediaStore = Store & { loadMedia?: (kind: 'avatar' | 'review_photo', id: string) => Promise<StoredImage | null> };
const sendImage = (res: ServerResponse, image: StoredImage, cache: string) => { res.writeHead(200, { 'content-type': image.type, 'content-length': image.data.length, 'cache-control': cache }); res.end(image.data); };

export function createApp({ store, engine = new Engine(store), authenticate, taste, calendar, rewards, notify, deleteAuthUser }: { store: MediaStore; engine?: Engine; authenticate: Authenticate; taste?: TasteService; calendar?: CalendarService; rewards?: RewardsService; notify?: NotifyService; deleteAuthUser?: (id: string) => Promise<void> }) {
  const factsLimit = rateLimiter(10, 60_000), mediaLimit = rateLimiter(60, 60_000), avatarLimit = rateLimiter(10, 60_000), socialLimit = rateLimiter(30, 60_000), streams = new Map<string, number>();
  const modelCalls = limiter(20, 60_000), writes = limiter(120, 60_000);
  const rsvpPage = limiter(60, 60_000), guestAdds = limiter(30, 24 * 3600_000);
  // Invitations: new friend requests and people invited to plans, per day (accepting and declining aren't limited).
  const friendAsks = limiter(40, 24 * 3600_000), planInvites = limiter(60, 24 * 3600_000), deletions = limiter(3, 3600_000);
  const tasteImports = limiter(10, 24 * 3600_000), tasteShares = limiter(100, 24 * 3600_000), tasteCalls = limiter(30, 60_000);
  const server = http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
    try {
      assert(allowedHosts().has(String(req.headers.host || '').toLowerCase().replace(/:\d+$/, '')), 'Unrecognized host.', 421);
      const url = new URL(req.url || '/', `http://${req.headers.host}`);
      // The one web page: a guest who isn't on Disco replies to an invitation by link.
      if (url.pathname.startsWith('/rsvp/')) {
        assert(rsvpPage.hit(String(req.socket.remoteAddress)), 'Too many requests. Try again in a minute.', 429);
        const token = url.pathname.slice(6);
        if (req.method === 'POST') {
          const form = new URLSearchParams((await readText(req, 2000)));
          try { engine.guestRsvp(token, String(form.get('r'))); } catch (e) { if (!(e instanceof AppError)) throw e; }
        } else assert(req.method === 'GET', 'Method not allowed.', 405);
        return page(res, rsvpHtml(engine.guestView(token), token));
      }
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
      if (calendar && url.pathname === '/api/calendar/google/callback' && req.method === 'GET') {
        const next = await calendar.googleCallback(url.searchParams.get('code'), url.searchParams.get('state'), url.searchParams.get('error'));
        res.writeHead(302, { location: next, 'cache-control': 'no-store' }); res.end(); return;
      }
      // Google's change notifications: authenticated by the channel token we gave Google, not a session.
      if (calendar && url.pathname === '/api/calendar/google/webhook' && req.method === 'POST') {
        const ok = await calendar.webhook(req.headers); res.writeHead(ok ? 200 : 403); res.end(); return;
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
        if (url.pathname === '/api/scene') {
          const get = (k: string) => url.searchParams.get(k), edges = ['south', 'west', 'north', 'east'].map(get);
          assert(edges.every(e => e === null) || edges.every(e => e !== null && e !== '' && Number.isFinite(Number(e))), 'Choose a valid map area.');
          const [south, west, north, east] = edges.map(Number);
          assert(edges[0] === null || (south >= -90 && north <= 90 && west >= -180 && east <= 180 && south < north && west < east), 'Choose a valid map area.');
          return json(res, 200, engine.scene(id, { q: (get('q') || '').slice(0, 80), box: edges[0] === null ? null : { south, west, north, east }, placeId: get('id') || '', kind: get('kind') || '', open: get('open') === '1' }));
        }
        if (url.pathname === '/api/place') return json(res, 200, engine.place(id, url.searchParams.get('id') || ''));
        // Each lookup can be a paid Places call; the app keeps results for the session, so this only bites on abuse.
        if (url.pathname === '/api/place-media') { assert(mediaLimit(id), 'Too many photo lookups. Try again in a minute.', 429); return json(res, 200, await engine.placeMedia(url.searchParams.get('id') || '')); }
        if (url.pathname === '/api/quickrate') return json(res, 200, engine.quickPicks(id));
        if (url.pathname === '/api/recommend') return json(res, 200, engine.recommend(id, url.searchParams.get('q') || 'restaurants'));
        if (url.pathname === '/api/rewards') { assert(rewards, 'Not found.', 404); return json(res, 200, await rewards.overview(id)); }
        if (url.pathname === '/api/notify') return json(res, 200, { settings: engine.notifyPrefs(id), recent: notify ? await notify.recent(id) : [] });
        if (url.pathname === '/api/rewards/ledger') { assert(rewards, 'Not found.', 404); return json(res, 200, await rewards.ledger(id)); }
        if (url.pathname === '/api/calendar/status') { assert(calendar, 'Not found.', 404); return json(res, 200, await calendar.status(id)); }
        if (url.pathname === '/api/calendar/week') { assert(calendar, 'Not found.', 404); return json(res, 200, await calendar.week(id, url.searchParams.get('start'), url.searchParams.get('days') ?? undefined)); }
        if (url.pathname === '/api/taste') return json(res, 200, await taste!.view(id));
        if (url.pathname === '/api/taste/export') {
          const md = await taste!.exportMarkdown(id);
          res.writeHead(200, { 'content-type': 'text/markdown; charset=utf-8', 'content-disposition': 'attachment; filename="taste.md"', 'cache-control': 'no-store' }); res.end(md); return;
        }
        if (url.pathname === '/api/calendar') {
          const p = engine.planFor(id, url.searchParams.get('id') || ''); assert(['confirmed', 'booked'].includes(p.state), 'Confirm the plan before adding it to your calendar.');
          res.writeHead(200, { 'content-type': 'text/calendar; charset=utf-8', 'content-disposition': 'attachment; filename="disco-plan.ics"' }); res.end(icsFile(p)); return;
        }
      }
      assert(req.method === 'POST', 'Not found.', 404);
      const upload = ['/api/avatar', '/api/review-photo'].includes(url.pathname);
      if (upload) assert(avatarLimit(id), 'Too many photo uploads. Try again in a minute.', 429);
      if (['/api/friends', '/api/friends/remove', '/api/block', '/api/unblock', '/api/report'].includes(url.pathname)) assert(socialLimit(id), 'Too many changes at once. Try again in a minute.', 429);
      if (url.pathname === '/api/taste/letterboxd/import' || url.pathname === '/api/taste/letterboxd') assert(tasteImports.hit(id), 'That’s a lot of imports for one day. Try again tomorrow.', 429);
      if (url.pathname === '/api/taste/share') assert(tasteShares.hit(id), 'That’s a lot of shares for one day. Try again tomorrow.', 429);
      if (url.pathname === '/api/plans/guest') assert(guestAdds.hit(id), 'That’s a lot of guests for one day. Try again tomorrow.', 429);
      const limit = url.pathname === '/api/calendar/apple/busy' ? 400_000 : url.pathname === '/api/taste/letterboxd/import' ? 2_200_000 : url.pathname === '/api/review-photo' ? 600_000 : upload ? 300_000 : 24000;
      const input = await body(req, limit); let result: unknown = { ok: true };
      const target = typeof input.userId === 'string' ? input.userId : '';
      if (url.pathname === '/api/friends' && input.accept !== true && input.decline !== true) assert(friendAsks.hit(id), 'That’s a lot of friend requests for one day. Try again tomorrow.', 429);
      if (url.pathname === '/api/plans/approve' || (url.pathname === '/api/plans/invitee' && input.add === true)) assert(planInvites.hit(id), 'That’s a lot of invitations for one day. Try again tomorrow.', 429);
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
        case '/api/friends': result = engine.friendRequest(id, target, input.accept === true, input.decline === true, input.via === 'invite' ? 'invite' : undefined); break;
        case '/api/friends/remove': result = engine.removeFriend(id, target); break;
        case '/api/block': result = engine.block(id, target); break;
        case '/api/unblock': result = engine.unblock(id, target); break;
        case '/api/report': result = engine.report(id, input); break;
        case '/api/companion': result = engine.setCompanion(id, input); break;
        case '/api/habits': assert(rewards, 'Not found.', 404); result = await rewards.createHabit(id, input); break;
        case '/api/habits/archive': assert(rewards, 'Not found.', 404); result = await rewards.archiveHabit(id, String(input.habitId || '')); break;
        case '/api/habits/checkin': assert(rewards, 'Not found.', 404); result = await rewards.checkin(id, String(input.habitId || ''), input.kind); break;
        case '/api/rewards/claim': assert(rewards, 'Not found.', 404); result = await rewards.claimOffer(id, String(input.offerId || ''), String(input.itemId || '')); break;
        case '/api/shop/buy': assert(rewards, 'Not found.', 404); result = await rewards.buy(id, String(input.itemId || '')); break;
        case '/api/calendar/google/start': assert(calendar, 'Not found.', 404); result = calendar.googleStart(id); break;
        case '/api/calendar/apple/busy': assert(calendar, 'Not found.', 404); result = await calendar.uploadApple(id, input.events); break;
        case '/api/calendar/disconnect': assert(calendar, 'Not found.', 404); result = await calendar.disconnect(id, input.provider); break;
        case '/api/plans/invitee': result = input.add === true ? engine.addInvitee(id, input.planId, target) : engine.removeInvitee(id, input.planId, target); break;
        case '/api/plans/guest': { const r = engine.addGuest(id, input.planId, input.name); result = { ...r, link: `${publicUrl()}/rsvp/${r.token}` }; break; }
        case '/api/plans/guest/remove': result = engine.removeGuest(id, input.planId, String(input.guestId || '')); break;
        case '/api/taste/start': await taste!.ensureStarted(id); result = await taste!.view(id); break;
        case '/api/taste/edit': await taste!.edit(id, input.doc); result = await taste!.view(id); break;
        case '/api/taste/delete': result = await taste!.deleteAll(id); break;
        case '/api/taste/letterboxd': result = await taste!.connectLetterboxd(id, input.username); break;
        case '/api/taste/letterboxd/import': result = await taste!.importLetterboxd(id, input.csv); break;
        case '/api/taste/pinterest/start': result = taste!.pinterestStart(id); break;
        case '/api/taste/share': result = await taste!.share(id, input); break;
        case '/api/taste/disconnect': result = await taste!.disconnect(id, input.source); break;
        case '/api/name': result = engine.setName(id, input.name); break;
        case '/api/notify/settings': result = engine.notifySettings(id, input); break;
        case '/api/notify/register': assert(notify, 'Not found.', 404); result = await notify.register(id, input.token, input.platform); break;
        case '/api/notify/unregister': assert(notify, 'Not found.', 404); result = await notify.unregister(id, input.token); break;
        case '/api/notify/opened': assert(notify, 'Not found.', 404); result = await notify.opened(id, input.id); break;
        case '/api/account/delete': {
          // Typed confirmation, so a stray tap can't do it. Then: take Disco's holds off Google, remove the person from
          // everyone's state, and delete the auth user, which cascades through every table.
          assert(deletions.hit(id), 'Try again in a bit.', 429);
          assert(String(input.confirm || '').trim().toUpperCase() === 'DELETE', 'Type DELETE to confirm.');
          assert(deleteAuthUser, 'Account deletion isn’t set up on this server.', 501);
          if (calendar) await calendar.disconnect(id, 'google').catch(() => {});
          if (taste) await taste.deleteAll(id).catch(() => {});
          const photos = engine.d.reviews.filter(r => r.userId === id && r.photoVersion).map(r => r.id);
          (store as { gone?: Set<string> }).gone?.add(id);
          engine.deleteUser(id);
          await (store as { idle?: () => Promise<void> }).idle?.();
          await deleteAuthUser(id);
          // Photos aren't tied to the profile row, so they're removed here.
          for (const r of photos) store.removeReviewPhoto(r);
          store.removeAvatar(id);
          result = { deleted: true };
          break;
        }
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
