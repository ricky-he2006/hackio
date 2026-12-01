/** Google Calendar, narrowest scopes: calendar.events (to add and update tentative holds, and read busy times) and
 *  calendar.freebusy. OAuth through a server callback with signed state, like Pinterest; tokens stored encrypted. */
import type { Fetcher } from '../taste/letterboxd.ts';

export const SCOPES = ['https://www.googleapis.com/auth/calendar.events', 'https://www.googleapis.com/auth/calendar.freebusy'];
const API = 'https://www.googleapis.com/calendar/v3';
export const googleConfigured = () => !!(process.env.GOOGLE_CALENDAR_CLIENT_ID && process.env.GOOGLE_CALENDAR_CLIENT_SECRET && process.env.GOOGLE_CALENDAR_REDIRECT_URI);
export interface Tokens { accessToken: string; refreshToken: string | null; expiresAt: string | null }
export interface GEvent { id: string; status?: string; summary?: string; transparency?: string; start: { dateTime?: string; date?: string }; end: { dateTime?: string; date?: string };
  extendedProperties?: { private?: Record<string, string> }; attendees?: { self?: boolean; responseStatus?: string }[] }

export function authorizeUrl(state: string) {
  const q = new URLSearchParams({ client_id: process.env.GOOGLE_CALENDAR_CLIENT_ID!, redirect_uri: process.env.GOOGLE_CALENDAR_REDIRECT_URI!, response_type: 'code',
    scope: SCOPES.join(' '), access_type: 'offline', prompt: 'consent', include_granted_scopes: 'false', state });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}
async function token(body: Record<string, string>, fetcher: Fetcher): Promise<Tokens & { scope: string }> {
  const res = await fetcher('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: process.env.GOOGLE_CALENDAR_CLIENT_ID!, client_secret: process.env.GOOGLE_CALENDAR_CLIENT_SECRET!, ...body }).toString(), signal: AbortSignal.timeout(8000) });
  const j: any = await res.json().catch(() => ({}));
  if (!res.ok || !j.access_token) throw new Error('Google didn’t accept the calendar connection. Try again.');
  return { accessToken: j.access_token, refreshToken: j.refresh_token ?? null, expiresAt: j.expires_in ? new Date(Date.now() + j.expires_in * 1000).toISOString() : null, scope: String(j.scope || '') };
}
export async function exchange(code: string, fetcher: Fetcher) {
  const t = await token({ grant_type: 'authorization_code', code, redirect_uri: process.env.GOOGLE_CALENDAR_REDIRECT_URI! }, fetcher);
  // Refuse a grant broader or narrower than asked: we only operate with exactly these scopes.
  const granted = new Set(t.scope.split(/\s+/));
  if (!SCOPES.every(s => granted.has(s))) throw new Error('Calendar access wasn’t fully granted. Allow events and free/busy to connect.');
  return t;
}
export async function refresh(t: Tokens, fetcher: Fetcher): Promise<Tokens> {
  if (!t.refreshToken) throw Object.assign(new Error('Reconnect Google Calendar.'), { expired: true });
  const n = await token({ grant_type: 'refresh_token', refresh_token: t.refreshToken }, fetcher);
  return { accessToken: n.accessToken, refreshToken: n.refreshToken || t.refreshToken, expiresAt: n.expiresAt };
}

async function call(method: string, path: string, t: Tokens, fetcher: Fetcher, body?: unknown): Promise<any> {
  const res = await fetcher(`${API}${path}`, { method, headers: { authorization: `Bearer ${t.accessToken}`, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(8000) });
  if (res.status === 401) throw Object.assign(new Error('Google Calendar access expired.'), { expired: true });
  if (res.status === 404 || res.status === 410) return null;
  if (!res.ok) throw new Error(`Google Calendar request failed (${res.status}).`);
  return res.status === 204 ? null : res.json();
}
/** Events in a window, expanded (recurring events as instances). */
export async function listEvents(t: Tokens, fromIso: string, toIso: string, fetcher: Fetcher): Promise<GEvent[]> {
  const out: GEvent[] = []; let page: string | undefined;
  for (let i = 0; i < 10; i++) {
    const q = new URLSearchParams({ timeMin: fromIso, timeMax: toIso, singleEvents: 'true', maxResults: '250', ...(page ? { pageToken: page } : {}) });
    const r = await call('GET', `/calendars/primary/events?${q}`, t, fetcher);
    out.push(...(r?.items || [])); page = r?.nextPageToken; if (!page) break;
  }
  return out;
}
export const insertEvent = (t: Tokens, body: unknown, f: Fetcher) => call('POST', '/calendars/primary/events', t, f, body);
export const patchEvent = (t: Tokens, id: string, body: unknown, f: Fetcher) => call('PATCH', `/calendars/primary/events/${encodeURIComponent(id)}`, t, f, body);
export const deleteEvent = (t: Tokens, id: string, f: Fetcher) => call('DELETE', `/calendars/primary/events/${encodeURIComponent(id)}`, t, f);
export const watch = (t: Tokens, channel: { id: string; token: string; address: string }, f: Fetcher) =>
  call('POST', '/calendars/primary/events/watch', t, f, { id: channel.id, type: 'web_hook', address: channel.address, token: channel.token });
export const stopChannel = (t: Tokens, channel: { id: string; resourceId: string }, f: Fetcher) => call('POST', '/channels/stop', t, f, channel);

/** Does this event make the person busy? Free (transparent), cancelled, declined, and Disco's own holds don't count
 *  (the engine already knows about plans). */
export function blocksTime(e: GEvent) {
  if (e.status === 'cancelled' || e.transparency === 'transparent') return false;
  if (e.extendedProperties?.private?.disco) return false;
  if (e.attendees?.some(a => a.self && a.responseStatus === 'declined')) return false;
  return !!(e.start?.dateTime || e.start?.date);
}
