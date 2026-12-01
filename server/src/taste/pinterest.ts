/** Pinterest API v5, read-only: boards:read and pins:read (plus the *_secret read scopes when PINTEREST_READ_SECRET=1 and
 *  the person grants them). OAuth code flow through a server callback; tokens are stored encrypted. Pin titles and
 *  descriptions are data: cleaned and capped before they are stored. */
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { cleanId, cleanLine } from './doc.ts';
import type { Signal } from './repo.ts';
import type { Fetcher } from './letterboxd.ts';

const API = 'https://api.pinterest.com/v5';
export const pinterestConfigured = () => !!(process.env.PINTEREST_CLIENT_ID && process.env.PINTEREST_CLIENT_SECRET && process.env.PINTEREST_REDIRECT_URI);
export const scopes = () => ['boards:read', 'pins:read', ...(process.env.PINTEREST_READ_SECRET === '1' ? ['boards:read_secret', 'pins:read_secret'] : [])];

export interface Tokens { accessToken: string; refreshToken: string | null; expiresAt: string | null; scope: string }

/** OAuth state: the user id and an expiry, signed, so the browser callback (which carries no session) can be trusted. */
export function makeState(userId: string, secret: Buffer, now = Date.now()) {
  const body = Buffer.from(JSON.stringify({ u: userId, e: now + 10 * 60_000, n: randomBytes(8).toString('hex') })).toString('base64url');
  return `${body}.${createHmac('sha256', secret).update(body).digest('base64url')}`;
}
export function readState(state: string, secret: Buffer, now = Date.now()): string | null {
  const [body, sig] = String(state || '').split('.');
  if (!body || !sig) return null;
  const want = Buffer.from(createHmac('sha256', secret).update(body).digest('base64url')), got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try { const { u, e } = JSON.parse(Buffer.from(body, 'base64url').toString()); return typeof u === 'string' && e > now ? u : null; } catch { return null; }
}

export function authorizeUrl(state: string) {
  const q = new URLSearchParams({ client_id: process.env.PINTEREST_CLIENT_ID!, redirect_uri: process.env.PINTEREST_REDIRECT_URI!, response_type: 'code', scope: scopes().join(','), state });
  return `https://www.pinterest.com/oauth/?${q}`;
}

async function tokenRequest(body: Record<string, string>, fetcher: Fetcher): Promise<Tokens> {
  const auth = Buffer.from(`${process.env.PINTEREST_CLIENT_ID}:${process.env.PINTEREST_CLIENT_SECRET}`).toString('base64');
  const res = await fetcher(`${API}/oauth/token`, { method: 'POST', headers: { authorization: `Basic ${auth}`, 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body).toString(), signal: AbortSignal.timeout(8000) });
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok || !json.access_token) throw new Error('Pinterest didn’t accept the connection. Try again.');
  return { accessToken: json.access_token, refreshToken: json.refresh_token ?? null, expiresAt: json.expires_in ? new Date(Date.now() + json.expires_in * 1000).toISOString() : null, scope: String(json.scope || '') };
}
export const exchangeCode = (code: string, fetcher: Fetcher = fetch) => tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: process.env.PINTEREST_REDIRECT_URI! }, fetcher);
export const refresh = (t: Tokens, fetcher: Fetcher = fetch) => t.refreshToken ? tokenRequest({ grant_type: 'refresh_token', refresh_token: t.refreshToken }, fetcher).then(n => ({ ...n, refreshToken: n.refreshToken || t.refreshToken })) : Promise.reject(new Error('Reconnect Pinterest.'));

async function get(path: string, token: string, fetcher: Fetcher): Promise<any> {
  const res = await fetcher(`${API}${path}`, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(8000) });
  if (res.status === 401) throw Object.assign(new Error('Pinterest access expired.'), { expired: true });
  if (!res.ok) throw new Error(`Pinterest request failed (${res.status}).`);
  return res.json();
}

/** Boards and their recent pins as signals. At most 25 boards and 50 pins per board per poll. */
export async function fetchSignals(token: string, fetcher: Fetcher = fetch): Promise<Signal[]> {
  const boards = (await get('/boards?page_size=25', token, fetcher)).items || [];
  const out: Signal[] = [];
  for (const b of boards.slice(0, 25)) {
    const name = cleanLine(b.name, 80); if (!name) continue;
    out.push({ source: 'pinterest', externalId: `board:${cleanId(b.id).slice(0, 60)}`, kind: 'board', title: name, detail: { pins: Number(b.pin_count) || 0, privacy: b.privacy === 'SECRET' ? 'secret' : 'public' }, occurredAt: new Date(b.created_at || Date.now()).toISOString() });
    const pins = (await get(`/boards/${encodeURIComponent(b.id)}/pins?page_size=50`, token, fetcher)).items || [];
    for (const p of pins.slice(0, 50)) {
      const title = cleanLine(p.title || p.description || p.alt_text, 120); if (!title) continue;
      out.push({ source: 'pinterest', externalId: `pin:${cleanId(p.id).slice(0, 60)}`, kind: 'pin', title, detail: { board: name }, occurredAt: new Date(p.created_at || Date.now()).toISOString() });
    }
  }
  return out;
}
