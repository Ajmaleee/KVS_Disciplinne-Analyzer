export interface Extracted {
  studentName: string | null; class: string | null; section: string | null;
  reason: string | null; originalReason: string | null; confidence: number;
}
export const UNCERTAIN_BELOW = 0.7;
const ROMAN: Record<string, string> = { I: '1', II: '2', III: '3', IV: '4', V: '5', VI: '6', VII: '7', VIII: '8', IX: '9', X: '10', XI: '11', XII: '12' };

const str = (v: unknown, max: number): string | null => {
  if (v === null || v === undefined) return null;
  const s = String(v).replace(/\s+/g, ' ').trim().slice(0, max);
  return s && !/^(null|n\/a|unknown|-+)$/i.test(s) ? s : null;
};

/** Accepts "10", "10th", "Class X", "9-B", "IX B", "10A". Returns null class when it cannot be read as 1 to 12. */
export function normaliseClass(rawClass: unknown, rawSection?: unknown): { class: string | null; section: string | null } {
  let section = str(rawSection, 3)?.toUpperCase() ?? null;
  if (section && !/^[A-Z]$/.test(section)) section = null;
  const s = str(rawClass, 20)?.replace(/^class\s*/i, '') ?? null;
  if (!s) return { class: null, section };
  let m = s.match(/^(\d{1,2})(?:st|nd|rd|th)?\s*[-/ ]*\s*([A-Za-z])?\b/);
  let cls: string | null = null, sec: string | null = null;
  if (m) { cls = m[1]; sec = m[2] ?? null; }
  else if ((m = s.match(/^(XII|XI|X|IX|VIII|VII|VI|V|IV|III|II|I)\s*[-/ ]*\s*([A-Za-z])?\b/i))) { cls = ROMAN[m[1].toUpperCase()]; sec = m[2] ?? null; }
  if (!cls || +cls < 1 || +cls > 12) return { class: null, section };
  return { class: String(+cls), section: section ?? (sec ? sec.toUpperCase() : null) };
}

export const normaliseName = (n: string) => n.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim();

/** Reuses an existing category when it differs only by case/spacing, so history stays consistent. */
export function canonicalReason(reason: string | null, known: string[]): string | null {
  if (!reason) return null;
  const clean = reason.replace(/\s+/g, ' ').trim();
  const hit = known.find((k) => k.toLowerCase() === clean.toLowerCase());
  return hit ?? clean.charAt(0).toUpperCase() + clean.slice(1);
}

/** Validates Gemini output. Throws on unusable output; skips (and counts) malformed rows. */
export function parseExtraction(text: string): { records: Extracted[]; rejected: number } {
  let data: unknown;
  try { data = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, '')); } catch { throw new Error('The AI returned text that is not valid JSON.'); }
  const rows = (data as { records?: unknown })?.records;
  if (!Array.isArray(rows)) throw new Error('The AI response did not contain a records list.');
  const records: Extracted[] = [];
  let rejected = 0;
  for (const r of rows) {
    if (!r || typeof r !== 'object') { rejected++; continue; }
    const o = r as Record<string, unknown>;
    const { class: cls, section } = normaliseClass(o.class, o.section);
    const conf = Number(o.confidence);
    records.push({
      studentName: str(o.studentName, 100), class: cls, section,
      reason: str(o.reason, 120), originalReason: str(o.originalReason, 200),
      confidence: Number.isFinite(conf) ? Math.min(1, Math.max(0, conf)) : 0,
    });
  }
  return { records, rejected };
}

export const isUncertain = (e: Extracted) => !e.studentName || !e.class || !e.reason || e.confidence < UNCERTAIN_BELOW;

export async function makeStudentId(name: string, cls: string, section: string | null): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${normaliseName(name)}|${cls}|${section ?? ''}`));
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, '0')).join('').slice(0, 20);
}
