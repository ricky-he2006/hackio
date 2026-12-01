/** Letterboxd: the public RSS feed (https://letterboxd.com/<username>/rss/) for recent activity, and a one-time CSV import
 *  of the export (ratings.csv, diary.csv, or watched.csv) for history. Titles are cleaned before they are stored. */
import { cleanId, cleanLine } from './doc.ts';
import type { Signal } from './repo.ts';

export const USERNAME = /^[A-Za-z0-9_]{1,40}$/;
export type Fetcher = (url: string, init?: RequestInit) => Promise<Response>;

const decode = (s: string) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&amp;/g, '&');
const tag = (xml: string, name: string) => { const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`)); return m ? decode(m[1]).trim() : ''; };

/** Films from a feed. Lists and other non-film items are skipped. Ratings are 0.5–5 stars, or null when unrated. */
export function parseRss(xml: string): Signal[] {
  const out: Signal[] = [];
  for (const [, item] of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const title = cleanLine(tag(item, 'letterboxd:filmTitle'), 150);
    if (!title) continue;
    const year = tag(item, 'letterboxd:filmYear').replace(/\D/g, '').slice(0, 4);
    const rating = Number(tag(item, 'letterboxd:memberRating'));
    const watched = tag(item, 'letterboxd:watchedDate');
    const link = tag(item, 'link');
    const guid = tag(item, 'guid') || link;
    out.push({
      source: 'letterboxd', externalId: cleanId(guid) || `${title}:${year}:${watched}`, kind: 'film',
      title: year ? `${title} (${year})` : title,
      detail: { rating: Number.isFinite(rating) && rating > 0 ? rating : null, rewatch: tag(item, 'letterboxd:rewatch') === 'Yes', liked: /liked/i.test(tag(item, 'letterboxd:memberLike')) || undefined },
      occurredAt: /^\d{4}-\d{2}-\d{2}$/.test(watched) ? `${watched}T12:00:00.000Z` : new Date(tag(item, 'pubDate') || Date.now()).toISOString(),
    });
  }
  return out;
}

/** A small CSV reader (quotes, escaped quotes, CRLF). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c === '"' && text[i + 1] === '"') { field += '"'; i++; } else if (c === '"') quoted = false; else field += c; continue; }
    if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(field); rows.push(row); row = []; field = ''; }
    else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows.filter(r => r.some(f => f.trim()));
}

/** Films from a Letterboxd export CSV. Rows without a film name are skipped; at most 5,000 rows are read. */
export function parseExport(csv: string): Signal[] {
  const [head, ...rows] = parseCsv(csv.replace(/^\uFEFF/, ''));
  if (!head) return [];
  const col = (name: string) => head.findIndex(h => h.trim().toLowerCase() === name);
  const name = col('name'), year = col('year'), uri = col('letterboxd uri'), rating = col('rating'), date = col('date'), watched = col('watched date');
  if (name < 0) throw new Error('That doesn’t look like a Letterboxd export. Use ratings.csv, diary.csv, or watched.csv from your export.');
  return rows.slice(0, 5000).flatMap(r => {
    const title = cleanLine(r[name], 150); if (!title) return [];
    const y = year >= 0 ? String(r[year] || '').replace(/\D/g, '').slice(0, 4) : '';
    const when = [watched, date].map(i => i >= 0 ? String(r[i] || '').trim() : '').find(d => /^\d{4}-\d{2}-\d{2}$/.test(d));
    const stars = rating >= 0 ? Number(r[rating]) : NaN;
    return [{ source: 'letterboxd' as const, externalId: cleanId(uri >= 0 && r[uri] ? r[uri] : `${title}:${y}`), kind: 'film',
      title: y ? `${title} (${y})` : title, detail: { rating: Number.isFinite(stars) && stars > 0 ? stars : null, imported: true },
      occurredAt: when ? `${when}T12:00:00.000Z` : new Date().toISOString() }];
  });
}

/** Fetches a public profile's feed. Throws a person-readable error when the profile doesn't exist or is unreachable. */
export async function fetchFeed(username: string, fetcher: Fetcher = fetch): Promise<Signal[]> {
  if (!USERNAME.test(username)) throw new Error('That isn’t a Letterboxd username.');
  let res: Response;
  try { res = await fetcher(`https://letterboxd.com/${username}/rss/`, { headers: { 'user-agent': 'Disco/1.0 (taste import)' }, redirect: 'error', signal: AbortSignal.timeout(8000) }); }
  catch { throw new Error('Letterboxd didn’t respond. Try again in a bit.'); }
  if (res.status === 404) throw new Error('We couldn’t find that Letterboxd profile. Check the username and that the profile is public.');
  if (!res.ok) throw new Error('Letterboxd didn’t respond. Try again in a bit.');
  const text = await res.text();
  if (text.length > 2_000_000) throw new Error('That feed is too large.');
  return parseRss(text);
}
