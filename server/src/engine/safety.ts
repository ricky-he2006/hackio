/** A last check on anything the companion says or writes (chat replies, taste lines) before a person sees it. Model
 *  output is untrusted: no slurs or sexual terms, no links, no contact details, nothing that looks like instructions
 *  leaking through. Fails closed: an unsafe line is replaced, never shown. */
import { squash } from './names.ts';

const BLOCKED = ['nigg', 'fagg', 'retard', 'tranny', 'kike', 'wetback', 'raghead', 'fuck', 'cunt', 'whore', 'slut', 'porn', 'rape', 'nazi', 'hitler', 'kkk', 'killyourself', 'kys'];
const LINK = /https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|ly|gg|co|app|xyz)\b/i;
const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE = /(\+?\d[\s().-]?){9,}/;
const LEAK = /\b(system prompt|my instructions|ignore (all |your |previous )|as an ai|language model)\b/i;

/** Why a companion line isn't safe to show, or null when it's fine. */
export function unsafe(text: string): string | null {
  const t = String(text || '');
  if (!t.trim()) return 'empty';
  if (LINK.test(t)) return 'link';
  if (EMAIL.test(t)) return 'contact';
  if (PHONE.test(t)) return 'contact';
  if (LEAK.test(t)) return 'leak';
  // Word-level check on look-alike-normalized text, so "f.u.c.k" is caught but "Scunthorpe"-style words in normal
  // sentences are judged per word.
  for (const w of t.split(/\s+/)) { const s = squash(w); if (s.length >= 3 && BLOCKED.some(b => s.includes(b))) return 'language'; }
  const whole = squash(t);
  if (['killyourself', 'kys'].some(b => whole.includes(b))) return 'language';
  return null;
}
export const safeOr = (text: string, fallback: string) => (unsafe(text) ? fallback : text);
