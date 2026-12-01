/** Name checks for companion names (and, in Phase 7, usernames). Names are shown to friends on plans and invites, so
 *  they're kept short, plain, and free of slurs and sexual terms. The list is deliberately small and matched after
 *  normalizing look-alike characters; reports catch what it misses. */

// Common substitutions people use to get around filters.
const LOOKALIKE: Record<string, string> = { '0': 'o', '1': 'i', '!': 'i', '3': 'e', '4': 'a', '@': 'a', '5': 's', '$': 's', '7': 't', '8': 'b', '9': 'g', '|': 'l' };
// Stems, matched inside the squashed name (so spacing and punctuation tricks don't help). Kept to unambiguous ones.
const BLOCKED = [
  'nigg', 'fagg', 'faggot', 'retard', 'tranny', 'kike', 'spic', 'chink', 'wetback', 'raghead', 'coon',
  'fuck', 'shit', 'cunt', 'bitch', 'whore', 'slut', 'dick', 'cock', 'pussy', 'penis', 'vagina', 'porn', 'rape', 'nazi', 'hitler', 'kkk',
];
// Stems that are fine inside common words ("Scunthorpe problem"): only blocked as the whole squashed name.
const WHOLE_ONLY = new Set(['coon', 'spic', 'dick', 'cock', 'rape']);

export const squash = (name: string) => name.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .split('').map(c => LOOKALIKE[c] ?? c).join('').replace(/[^a-z]/g, '');

/** A problem with this name, in words a person can act on, or null when it's fine. */
export function nameProblem(raw: string, { max = 20 }: { max?: number } = {}): string | null {
  const name = raw.normalize('NFC').replace(/\s+/g, ' ').trim();
  if (!name) return 'Give your companion a name.';
  if ([...name].length > max) return `Keep it to ${max} characters.`;
  // Letters (any script), numbers, spaces, and a little punctuation. No emoji, symbols, or links.
  if (!/^[\p{L}\p{N}][\p{L}\p{N} '.\-]*$/u.test(name)) return 'Use letters, numbers, spaces, and - or \' only.';
  if (/https?:|www\.|\.(com|net|org|io)\b/i.test(name)) return 'Names can’t be links.';
  const flat = squash(name);
  if (BLOCKED.some(stem => WHOLE_ONLY.has(stem) ? flat === stem : flat.includes(stem))) return 'Pick a different name. Friends see this on plans and invites.';
  return null;
}
export const cleanName = (raw: string) => raw.normalize('NFC').replace(/\s+/g, ' ').trim();
