/** The four standard categories. Anything else becomes a new category that is remembered for future uploads. */
export const SEED_CATEGORIES = ['Improper hair', 'Improper haircut', 'Improper footwear', 'Missing ID card'];

/** Meaning-based matching of free text to a standard category. Returns null when the text fits none of them. */
export function matchSeed(...texts: (string | null | undefined)[]): string | null {
  const t = texts.filter(Boolean).join(' | ').toLowerCase();
  if (!t) return null;
  const hair = /\bhairs?\b|hairstyle|\bgel\b|ponytail|mohawk/.test(t);
  if (/hair\s*-?\s*cut|haircut|hair\s*-?\s*style|hairstyle|barber|\bfade\b/.test(t) || (hair && /\b(cut|trim|trimmed|cutting|stylish|style|styled)\b/.test(t))) return 'Improper haircut';
  if (hair) return 'Improper hair';
  if (/shoe|sandal|slipper|footwear|sneaker|\bboots?\b|flip.?flop|chappal|crocs/.test(t)) return 'Improper footwear';
  if (/\bid\b|\bi\.d\b|id[- ]?card|identity|i[- ]?card|lanyard/.test(t)) return 'Missing ID card';
  return null;
}

const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean).map((w) => w.replace(/(es|s)$/, '')).sort().join(' ');
const tidy = (s: string) => {
  const c = s.replace(/\s+/g, ' ').trim().slice(0, 60);
  const base = c === c.toUpperCase() ? c.toLowerCase() : c;
  return base.charAt(0).toUpperCase() + base.slice(1);
};

/**
 * 1. Meaning rules on what was written (and the AI's label) decide the four standard categories.
 * 2. Otherwise reuse an existing category if it is the same up to case, spacing and plurals.
 * 3. Otherwise it is a NEW category: returned with isNew = true so the caller can store it.
 */
export function resolveCategory(reason: string | null, original: string | null, known: string[]): { category: string | null; isNew: boolean } {
  const seed = matchSeed(original, reason);
  if (seed) return { category: seed, isNew: false };
  const label = reason ?? original;
  if (!label || !label.trim()) return { category: null, isNew: false };
  const k = key(label);
  const hit = known.find((x) => key(x) === k);
  return hit ? { category: hit, isNew: false } : { category: tidy(label), isNew: true };
}
