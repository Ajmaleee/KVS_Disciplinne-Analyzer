import type { Env } from './env';
import { parseExtraction, type Extracted } from '../../shared/validate';

const SCHEMA = {
  type: 'OBJECT',
  properties: {
    records: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          studentName: { type: 'STRING', nullable: true }, class: { type: 'STRING', nullable: true }, section: { type: 'STRING', nullable: true },
          reason: { type: 'STRING', nullable: true }, originalReason: { type: 'STRING', nullable: true }, confidence: { type: 'NUMBER' },
        },
        required: ['studentName', 'class', 'section', 'reason', 'originalReason', 'confidence'],
      },
    },
  },
  required: ['records'],
};

export function buildPrompt(knownReasons: string[]): string {
  return `You are reading a photograph of a school's daily uniform-defaulter list. It may be handwritten or printed, a table or a plain list.
Return one record for every student row you can see.
Rules:
- studentName: exactly as written. If unreadable or missing, return null. Never invent or complete a name.
- class: the class number 1 to 12 as written (convert Roman numerals). If missing or unreadable, return null. Never guess.
- section: a single letter if written, otherwise null.
- reason: the CATEGORY of the violation, chosen by MEANING, not by exact wording. Standard categories:
  "Improper hair" (untidy, long, dyed, gelled hair), "Improper haircut" (wrong hairstyle or haircut, hair needing a cut),
  "Improper footwear" (any shoes, sandals, slippers, socks-and-shoes problem), "Missing ID card" (ID / identity card not worn or missing).
  Example: "shoes not proper" -> "Improper footwear"; "no id" -> "Missing ID card".
  Use a standard or existing category whenever the meaning fits.${knownReasons.length ? `\n  Existing categories: ${knownReasons.slice(0, 60).join('; ')}.` : ''}
  Only if NONE fits, invent ONE short new label (2 to 4 words, e.g. "Improper belt", "Untrimmed nails") and reuse that exact label for every similar violation.
- originalReason: the reason exactly as written, or null.
- confidence: 0 to 1, how sure you are the whole row was read correctly. Use below 0.7 for blurry, ambiguous or partly guessed rows.
- Do not skip unclear rows; include them with low confidence and null fields.
- If the image has no defaulter list, return an empty records array.
If a row lists several students for one reason, return one record per student. If one student has several different violations, return one record per violation.`;
}

export async function extractFromImage(env: Env, image: { mime: string; base64: string }, knownReasons: string[], modelOverride?: string): Promise<{ records: Extracted[]; rejected: number }> {
  if (!env.GEMINI_API_KEY) throw new Error('The Gemini API key is not configured.');
  const model = modelOverride || env.GEMINI_MODEL || 'gemini-2.5-flash';
  const body = JSON.stringify({
    contents: [{ parts: [{ text: buildPrompt(knownReasons) }, { inline_data: { mime_type: image.mime, data: image.base64 } }] }],
    generationConfig: { responseMimeType: 'application/json', responseSchema: SCHEMA, temperature: 0 },
  });
  let lastErr = 'The AI service did not respond.';
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY }, body,
    });
    if (res.ok) {
      const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
      const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
      if (!text) throw new Error('The AI returned an empty response for this image.');
      return parseExtraction(text);
    }
    lastErr = `The AI service returned an error (${res.status}).`;
    if (res.status !== 429 && res.status < 500) break;
    await new Promise((r) => setTimeout(r, 1500));
  }
  throw new Error(lastErr);
}
