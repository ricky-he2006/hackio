/** Formatting and plan-status helpers, ported unchanged from public/app.js so copy stays identical. */
import type { Me, Option, Place, Plan, User } from '@/api/types';
import { EXTRA, PALETTE, colors } from '@/theme';

/** Friends who use Disco and can be planned with. Seeded demo people are fictional: they vouch for places only. */
export const canPlan = (u: { fictional?: boolean } | undefined) => !!u && !u.fictional;

export function colorOf(u: User | null | undefined, me?: User | null): string {
  if (!u) return '#D9C8FF';
  if (me && u.id === me.id) return '#B79CFF';
  if (u.color && PALETTE[u.color]) return PALETTE[u.color];
  let h = 0;
  for (const c of String(u.id)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return EXTRA[h % EXTRA.length];
}
export const firstRaw = (u?: { name?: string } | null) => (u?.name || '').split(' ')[0];
export const names = (list: string[]) => (list.length <= 1 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`);
export const initials = (name?: string) =>
  String(name || '')
    .split(/\s+/)
    .filter(w => /^[A-Za-z0-9]/.test(w))
    .slice(0, 2)
    .map(w => w[0].toUpperCase())
    .join('');
export const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

const EAT = /restaurant|fast_food|food|cafe|coffee|tea|bar|pub|brew|pizza|bakery|brunch|ice_cream|confectionery|dining|american|italian|german|mediterranean|steak|sushi|indian|french|spanish|seafood|latin|mexican|ramen|burger/;
export function group(p?: Place | null): string {
  const c = String(p?.category || '').toLowerCase();
  if (p && ['Music', 'Movies & TV', 'Products', 'Books'].includes(p.category)) return p.category;
  if (/theat|cinema|nightclub|arts_centre|entertainment|immersive|concert|comedy|festival/.test(c)) return 'Live Events';
  return EAT.test(c) ? 'Eat & Drink' : 'Places';
}
export function typeTag(p?: Place | null): [string, string] {
  const c = String(p?.category || '').toLowerCase();
  const media: Record<string, [string, string]> = { Music: ['Album', '#E6DEFF'], 'Movies & TV': ['Movie', '#DDEFFC'], Books: ['Book', '#FFF0C2'], Products: ['Product', '#F1EBFF'] };
  if (p && media[p.category]) return media[p.category];
  if (/cafe|coffee|tea|bakery|ice_cream|confectionery/.test(c)) return ['Café', '#F1EBFF'];
  if (/bar|pub|brew|nightclub/.test(c)) return ['Bar', '#E6DEFF'];
  if (EAT.test(c)) return ['Restaurant', '#FFE0D6'];
  if (group(p) === 'Live Events') return [/cinema/.test(c) ? 'Cinema' : 'Live', '#FFF0C2'];
  return [cap(c.replace(/_/g, ' ')) || 'Place', '#FFFDF7'];
}
export const price = (p?: Place | null) => (p?.price == null ? '' : p.price < 15 ? '$' : p.price < 30 ? '$$' : '$$$');
export const distance = (p?: Place | null) =>
  p && Number.isFinite(p.distance) ? `${((p.distance as number) * 0.621371).toFixed(1)} mi from ${p.distanceSource === 'your location' ? 'you' : 'OSU'}` : '';

const GAPS: [RegExp, string | ((m: RegExpMatchArray) => string)][] = [
  [/^Date/, 'good for a date'], [/^Quiet/, 'quiet'], [/^Opening hours/, 'hours'], [/^Closed/, 'open then'], [/^Current menu prices/, 'prices'],
  [/^Above your/, 'under your price'], [/^Distance uses/, ''], [/^(\w+) not confirmed/, m => m[1].toLowerCase()],
];
export function shortGap(text: string) {
  for (const [re, out] of GAPS) {
    const m = text.match(re);
    if (m) return typeof out === 'function' ? out(m) : out;
  }
  return text;
}
const DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
export const ampm = (t: string) => {
  let [h, m] = t.split(':').map(Number);
  const pm = h >= 12 && h < 24;
  h = h % 12 || 12;
  return `${h}${m ? ':' + String(m).padStart(2, '0') : ''}${pm ? 'pm' : 'am'}`;
};
export function hoursOn(raw: string | null | undefined, day: number): [string, string] | null {
  for (const rule of String(raw || '').split(';')) {
    const m = rule.trim().match(/^([A-Za-z,\- ]+?)\s+(\d{1,2}:\d{2})-(\d{1,2}:\d{2})/);
    if (!m) continue;
    const covers = m[1].split(',').some(part => {
      const [a, b] = part.trim().split('-');
      const ia = DAYS.indexOf(a), ib = b ? DAYS.indexOf(b) : ia;
      return ia >= 0 && ib >= 0 && (ia <= ib ? day >= ia && day <= ib : day >= ia || day <= ib);
    });
    if (covers) return [m[2], m[3]];
  }
  return null;
}
export const hoursLabel = (p?: Place | null, day = 6) => {
  const h = hoursOn(p?.hours, day);
  return h ? `Open ${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][day]} ${ampm(h[0])}–${ampm(h[1])}` : '';
};
export const meta = (parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' · ');

export function ago(value: string, now = Date.now()) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(value))) {
    const today = new Date(now).toLocaleDateString('en-CA');
    const days = Math.round((+new Date(today + 'T12:00:00') - +new Date(`${value}T12:00:00`)) / 86400000);
    return days <= 0 ? 'Today' : days === 1 ? 'Yesterday' : days < 7 ? `${days}d` : new Date(`${value}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }
  const t = Date.parse(value), s = (now - t) / 1000;
  if (!Number.isFinite(s)) return '';
  if (s < 0) return new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))}m`;
  if (s < 86400) return `${Math.round(s / 3600)}h`;
  if (s < 172800) return 'Yesterday';
  if (s < 604800) return `${Math.round(s / 86400)}d`;
  return new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}
export const reviewDate = (value: string) => {
  const t = Date.parse(String(value));
  return Number.isFinite(t) ? new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
};
export function dparts(date: string) {
  const d = new Date(`${date}T12:00:00`), f = (o: Intl.DateTimeFormatOptions) => d.toLocaleDateString('en-US', o);
  return { w: f({ weekday: 'short' }).toUpperCase(), d: d.getDate(), m: f({ month: 'short' }).toUpperCase(), long: f({ weekday: 'long' }), short: f({ weekday: 'short', month: 'short', day: 'numeric' }), md: f({ month: 'short', day: 'numeric' }) };
}
export const t12 = (time: string, suffix = true) => {
  const [h, m] = String(time).split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')}${suffix ? (h >= 12 ? ' pm' : ' am') : ''}`;
};
export const plus = (time: string, mins: number) => {
  const [h, m] = time.split(':').map(Number), t = h * 60 + m + mins;
  return `${String(Math.floor(t / 60) % 24).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
};
export const partOfDay = (time: string) => {
  const h = Number(String(time).split(':')[0]);
  return h < 12 ? 'morning' : h < 17 ? 'afternoon' : 'evening';
};
export const todayISO = () => new Date().toLocaleDateString('en-CA');

export interface Stop { label: string; place: Place; time: string }
export function stops(o: Option): Stop[] {
  const h = Number(o.time.split(':')[0]), cafe = typeTag(o.place)[0] === 'Café';
  const list: Stop[] = [{ label: `${h < 11 ? 'Brunch' : cafe ? 'Coffee' : h < 16 ? 'Lunch' : 'Dinner'} at ${o.place.name}`, place: o.place, time: o.time }];
  if (o.activity) list.push({ label: `${group(o.activity) === 'Live Events' ? 'Show at' : 'Then'} ${o.activity.name}`, place: o.activity, time: plus(o.time, 60) });
  return list;
}
export const WORDS = ['', 'one', 'both', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];

export type StatusKey = 'cancelled' | 'confirmed' | 'ok' | 'working';
export function status(p: Plan): { key: StatusKey; label: string; tone: 'gray' | 'green' | 'coral' | 'yellow'; bg: string } {
  if (p.state === 'cancelled') return { key: 'cancelled', label: 'Cancelled', tone: 'gray', bg: '#E4E1DA' };
  if (['confirmed', 'booked'].includes(p.state)) return { key: 'confirmed', label: 'Confirmed', tone: 'green', bg: '#79D18A' };
  if (p.isHost && ['awaiting_approval', 'needs_decision'].includes(p.state)) return { key: 'ok', label: 'Needs your OK', tone: 'coral', bg: '#FF6F59' };
  if (!p.isHost && p.canRsvp && ['pending', 'reconfirm'].includes(p.myRsvp || '')) return { key: 'ok', label: 'Needs your OK', tone: 'coral', bg: '#FF6F59' };
  return { key: 'working', label: 'Working it out', tone: 'yellow', bg: '#FFD666' };
}
export const STATUS_TILT: Record<StatusKey, number> = { ok: 4, confirmed: -3, cancelled: 3, working: -4 };
export function statusLine(p: Plan, me: Me) {
  const others = p.participants.filter(u => u.id !== p.hostId), replied = others.filter(u => ['in', 'out'].includes(p.rsvps[u.id])).length;
  if (p.state === 'cancelled') return 'Cancelled by the host';
  if (p.state === 'booked') return 'Demo booking made';
  if (p.state === 'confirmed') return 'Everyone’s in';
  if (p.isHost && p.state === 'awaiting_approval') return p.hasPendingChange && p.changeBy && p.changeBy.id !== me.id ? `${firstRaw(p.changeBy)} asked for ${t12(p.option.time, false)}` : 'Ready for your OK';
  if (p.isHost && p.state === 'needs_decision') return 'Needs a new plan';
  if (!p.isHost && ['invited', 'needs_decision'].includes(p.state) && p.myRsvp === 'reconfirm') return 'Reconfirm the new time';
  if (!p.isHost && ['invited', 'needs_decision'].includes(p.state) && p.myRsvp === 'pending') return 'Your reply needed';
  if (p.state === 'invited') return `${replied} of ${others.length} replied`;
  return 'Agents are working it out';
}
export type PlanRoute = 'working' | 'approve' | 'changed' | 'details' | 'invite';
export function planRoute(p: Plan): PlanRoute {
  if (p.isHost) {
    if (['negotiating', 'drafting', 'needs_decision'].includes(p.state)) return 'working';
    if (p.state === 'awaiting_approval') return p.hasPendingChange ? 'changed' : 'approve';
    return 'details';
  }
  return ['invited', 'needs_decision'].includes(p.state) ? 'invite' : 'details';
}
export const lastEntry = (p: Plan, userId: string) => p.log.filter(l => l.userId === userId && l.round === p.round).at(-1);

const SORTED: Record<string, (t: string) => string> = {
  schedule: t => `Moved to ${t} so everyone can come`,
  budget: () => 'Brought the cost down to fit everyone',
  dietary_unverified: () => 'Checked the food works for everyone',
  closed: () => 'Picked a time they’re open',
  preference: () => 'Swapped in a spot the group likes more',
};
export function sortedItems(p: Plan) {
  const r = p.resolved || [], items = r.map(code => SORTED[code]?.(t12(p.option.time, false))).filter(Boolean) as string[];
  if (!r.includes('schedule')) items.push('Works with everyone’s schedule');
  if (!r.includes('budget')) items.push('Fits everyone’s budget');
  if (!r.includes('dietary_unverified')) items.push('Food works for everyone');
  return items;
}
export function stuckReplies(p: Plan) {
  const next = new Date(`${p.option.date}T12:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  const [h, m] = p.option.time.split(':').map(Number), later = Math.min(h * 60 + m + 90, 22 * 60);
  const laterTime = `${String(Math.floor(later / 60)).padStart(2, '0')}:${String(later % 60).padStart(2, '0')}`;
  return [`Try ${next.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' })}`, laterTime !== p.option.time ? `Try ${t12(laterTime)}` : null, `Up to $${Number(p.option.allowance) + 10}`, 'Another place'].filter(Boolean) as string[];
}
export const scoreText = (n: number) => Number(n).toFixed(1);
export const inkOn = colors.ink;
