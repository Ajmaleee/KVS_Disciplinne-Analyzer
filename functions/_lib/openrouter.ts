import type { Env } from './env';
import { parseExtraction, type Extracted } from '../../shared/validate';
import { buildPrompt } from './gemini';

const str = { type: ['string', 'null'] };
const SCHEMA = {
  type: 'object', additionalProperties: false, required: ['records'],
  properties: { records: { type: 'array', items: { type: 'object', additionalProperties: false,
    required: ['studentName', 'class', 'section', 'reason', 'originalReason', 'confidence'],
    properties: { studentName: str, class: str, section: str, reason: str, originalReason: str, confidence: { type: 'number' } } } } },
};

export async function extractViaOpenRouter(env: Env, model: string, image: { mime: string; base64: string }, known: string[], privacyStrict: boolean): Promise<{ records: Extracted[]; rejected: number }> {
  if (!env.OPENROUTER_API_KEY) throw new Error('The OpenRouter API key is not set.');
  const messages = [{ role: 'user', content: [
    { type: 'text', text: buildPrompt(known) },
    { type: 'image_url', image_url: { url: `data:${image.mime};base64,${image.base64}` } },
  ] }];
  let useSchema = true, lastErr = 'The AI service did not respond.';
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST', headers: { Authorization: `Bearer ${env.OPENROUTER_API_KEY}`, 'Content-Type': 'application/json', 'X-Title': 'KVS Discipline Analytics' },
      body: JSON.stringify({
        model, messages, temperature: 0,
        // Only route to providers that do not store or train on prompts (when the admin turns this on).
        ...(privacyStrict ? { provider: { data_collection: 'deny' } } : {}),
        ...(useSchema ? { response_format: { type: 'json_schema', json_schema: { name: 'defaulter_records', strict: true, schema: SCHEMA } } } : {}),
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as { choices?: { message?: { content?: string | { text?: string }[] } }[]; error?: { message?: string } };
      const c = data.choices?.[0]?.message?.content;
      const text = typeof c === 'string' ? c : Array.isArray(c) ? c.map((p) => p.text ?? '').join('') : '';
      if (!text) throw new Error(data.error?.message ? `The AI returned an error: ${data.error.message}` : 'The AI returned an empty response for this image.');
      return parseExtraction(text);
    }
    if (res.status === 401) throw new Error('The OpenRouter API key was rejected.');
    if (res.status === 402) throw new Error('The OpenRouter account has no credit left.');
    if (res.status === 404) throw new Error(privacyStrict ? `No provider for "${model}" meets the privacy setting.` : `Model "${model}" is not available.`);
    lastErr = `The AI service returned an error (${res.status}).`;
    if (res.status === 400 && useSchema) { useSchema = false; continue; } // model lacks structured output: rely on prompt + validator
    if (res.status !== 429 && res.status < 500) break;
    await new Promise((r) => setTimeout(r, 1500));
  }
  throw new Error(lastErr);
}

export interface ModelInfo { id: string; name: string; free: boolean; context: number }
let cache: { at: number; list: ModelInfo[] } | null = null;

/** Live catalogue of OpenRouter models that accept images and return text (public endpoint, no key needed). Free models first. */
export async function listVisionModels(): Promise<ModelInfo[]> {
  if (cache && Date.now() - cache.at < 10 * 60_000) return cache.list;
  const res = await fetch('https://openrouter.ai/api/v1/models');
  if (!res.ok) throw new Error(`Could not load the model list (${res.status}).`);
  const data = (await res.json()) as { data?: { id: string; name?: string; context_length?: number; pricing?: { prompt?: string; completion?: string }; architecture?: { input_modalities?: string[]; output_modalities?: string[] } }[] };
  const list = (data.data ?? [])
    .filter((m) => m.architecture?.input_modalities?.includes('image') && (m.architecture.output_modalities ?? ['text']).includes('text'))
    .map((m) => ({ id: m.id, name: m.name ?? m.id, free: Number(m.pricing?.prompt) === 0 && Number(m.pricing?.completion) === 0, context: m.context_length ?? 0 }))
    .sort((a, b) => Number(b.free) - Number(a.free) || a.name.localeCompare(b.name));
  cache = { at: Date.now(), list };
  return list;
}
/** Best free vision models right now: largest context first (a rough proxy for capability), up to `n`. */
export const pickAutoFree = (list: ModelInfo[], n = 3) => list.filter((m) => m.free).sort((a, b) => b.context - a.context).slice(0, n).map((m) => m.id);
