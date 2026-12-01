/** taste.md: what someone's companion knows about them. Sections: Core taste, Current phases (dated), Dislikes, Social,
 *  Personality. Max ~3 pages. Only its owner ever sees it, and only their own companion reads it. */

export interface Phase { label: string; note: string; since: string /* YYYY-MM-DD */ }
export interface TasteDoc { core: string[]; phases: Phase[]; dislikes: string[]; social: string[]; personality: string[] }
export type Section = 'core' | 'phases' | 'dislikes' | 'social' | 'personality';
export const SECTIONS: [Section, string][] = [['core', 'Core taste'], ['phases', 'Current phases'], ['dislikes', 'Dislikes'], ['social', 'Social'], ['personality', 'Personality']];
export const MAX_CHARS = 9000; // ~3 pages
const LIMITS: Record<Section, number> = { core: 24, phases: 12, dislikes: 16, social: 12, personality: 8 };

export const emptyDoc = (): TasteDoc => ({ core: [], phases: [], dislikes: [], social: [], personality: [] });

/** One line of ingested or edited text made safe to store and show: no control characters, markdown, or links; one
 *  line; capped. Ingested text is data, so it is flattened rather than interpreted. */
export function cleanLine(value: unknown, max = 120): string {
  return String(value ?? '')
    .normalize('NFC')
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+|www\.\S+/gi, '')
    .replace(/[#*_`>|<\[\]{}\\]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
    .trim();
}
/** An identifier from a source (URI, guid): one line, no control characters, capped. Unlike cleanLine, keeps URLs. */
export const cleanId = (value: unknown) => String(value ?? '').replace(/[\u0000-\u001f\u007f-\u009f\s]+/g, '').slice(0, 200);
const uniq = (lines: string[]) => { const seen = new Set<string>(); return lines.filter(l => { const k = l.toLowerCase(); if (!l || seen.has(k)) return false; seen.add(k); return true; }); };

/** Clamp a document to the section limits and the overall size. */
export function normalizeDoc(d: Partial<TasteDoc>): TasteDoc {
  const out: TasteDoc = {
    core: uniq((d.core || []).map(l => cleanLine(l, 60))).slice(0, LIMITS.core),
    phases: (d.phases || []).map(p => ({ label: cleanLine(p.label, 60), note: cleanLine(p.note, 80), since: /^\d{4}-\d{2}-\d{2}$/.test(p.since) ? p.since : new Date().toISOString().slice(0, 10) }))
      .filter(p => p.label).filter((p, i, all) => all.findIndex(q => q.label.toLowerCase() === p.label.toLowerCase()) === i).slice(0, LIMITS.phases),
    dislikes: uniq((d.dislikes || []).map(l => cleanLine(l, 60))).slice(0, LIMITS.dislikes),
    social: uniq((d.social || []).map(l => cleanLine(l, 160))).slice(0, LIMITS.social),
    personality: uniq((d.personality || []).map(l => cleanLine(l, 200))).slice(0, LIMITS.personality),
  };
  // Over the size cap: trim the longest sections from the end until it fits.
  while (render(out).length > MAX_CHARS) {
    const longest = (['core', 'social', 'personality', 'dislikes', 'phases'] as Section[]).sort((a, b) => out[b].length - out[a].length)[0];
    if (!out[longest].length) break;
    (out[longest] as unknown[]).pop();
  }
  return out;
}

const month = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

/** Markdown, as exported and as stored (encrypted). */
export function render(d: TasteDoc): string {
  const parts = ['# taste.md', ''];
  for (const [key, title] of SECTIONS) {
    parts.push(`## ${title}`);
    if (key === 'phases') for (const p of d.phases) parts.push(`- ${p.label}${p.note ? ` · ${p.note}` : ''} (since ${p.since})`);
    else for (const line of d[key]) parts.push(`- ${line}`);
    parts.push('');
  }
  return parts.join('\n');
}

/** Parses what render() writes. Unknown headings and non-list lines are ignored. */
export function parse(md: string): TasteDoc {
  const d = emptyDoc(); let section: Section | null = null;
  for (const raw of String(md || '').split('\n')) {
    const line = raw.trim();
    const heading = line.match(/^##\s+(.+)$/);
    if (heading) { section = SECTIONS.find(([, t]) => t.toLowerCase() === heading[1].trim().toLowerCase())?.[0] ?? null; continue; }
    const item = line.match(/^[-*]\s+(.+)$/);
    if (!section || !item) continue;
    if (section === 'phases') {
      const m = item[1].match(/^(.*?)(?:\s+·\s+(.*?))?\s*\(since (\d{4}-\d{2}-\d{2})\)$/);
      d.phases.push(m ? { label: m[1], note: m[2] || '', since: m[3] } : { label: item[1], note: '', since: new Date().toISOString().slice(0, 10) });
    } else d[section].push(item[1]);
  }
  return normalizeDoc(d);
}

/** A comparable key for a line in any section (phases compare by label). */
export const lineKey = (section: Section, line: string | Phase) => (section === 'phases' ? (line as Phase).label : line as string).toLowerCase().trim();

/** The line a suggestion can cite: "Suggested because: jazz kick, Nov 2026" or "...: pizza (core taste)". */
export function citeTaste(d: TasteDoc | null | undefined, text: string): string | null {
  if (!d) return null;
  const hay = ` ${text.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ')} `;
  const hits = (line: string) => {
    const words = line.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w.length >= 4 && !STOP.has(w));
    return words.some(w => hay.includes(` ${w} `) || hay.includes(` ${w.replace(/s$/, '')} `) || hay.includes(` ${w}s `));
  };
  const phase = d.phases.find(p => hits(p.label));
  if (phase) return `Suggested because: ${phase.label.toLowerCase()}, ${new Date(`${phase.since}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' })}`;
  const core = d.core.find(hits);
  return core ? `Suggested because: ${core.toLowerCase()} (core taste)` : null;
}
const STOP = new Set(['with', 'from', 'that', 'this', 'into', 'your', 'their', 'films', 'film', 'board', 'boards', 'kick', 'phase', 'lately', 'things', 'stuff', 'places', 'spots', 'good', 'great', 'loved', 'logged', 'saves', 'shows']);

export { month as shortDate };
