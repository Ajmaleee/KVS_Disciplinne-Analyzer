import type { Env } from './env';
import type { Extracted } from '../../shared/validate';
import { AUTO_FREE, DEFAULT_AI_CONFIG, GEMINI_DEFAULT, KEY_NAME, PROVIDER_LABEL, validateAiConfig, type AiConfig, type ModelRef, type Provider } from '../../shared/ai';
import { getDoc } from './firestore';
import { extractFromImage } from './gemini';
import { extractViaOpenRouter, listVisionModels, pickAutoFree } from './openrouter';
import { extractViaAnthropic } from './anthropic';

export const hasKey = (env: Env, p: Provider) => !!(p === 'openrouter' ? env.OPENROUTER_API_KEY : p === 'anthropic' ? env.ANTHROPIC_API_KEY : env.GEMINI_API_KEY);
export const keyStatus = (env: Env) => ({ openrouter: hasKey(env, 'openrouter'), anthropic: hasKey(env, 'anthropic'), gemini: hasKey(env, 'gemini') });

export async function loadAiConfig(env: Env): Promise<AiConfig> {
  try {
    const d = await getDoc(env, 'system/ai');
    if (d?.json) { const v = validateAiConfig(JSON.parse(String(d.json))); if (v.ok) return v.ok; }
  } catch { /* fall back to the default */ }
  return defaultConfigFor(env);
}

/** Before an admin saves a choice: free OpenRouter models if that key exists, otherwise whichever provider key is present. */
export function defaultConfigFor(env: Env): AiConfig {
  if (hasKey(env, 'openrouter')) return DEFAULT_AI_CONFIG;
  if (hasKey(env, 'gemini')) return { ...DEFAULT_AI_CONFIG, primary: { provider: 'gemini', model: env.GEMINI_MODEL || GEMINI_DEFAULT } };
  if (hasKey(env, 'anthropic')) return { ...DEFAULT_AI_CONFIG, primary: { provider: 'anthropic', model: 'claude-sonnet-5-5' } };
  return DEFAULT_AI_CONFIG;
}

/** Expands the saved choice into the ordered list of models to try. */
export async function buildChain(env: Env, cfg: AiConfig): Promise<ModelRef[]> {
  const chain: ModelRef[] = [];
  let free: string[] | null = null;
  for (const r of [cfg.primary, cfg.fallback]) {
    if (!r) continue;
    if (r.model === AUTO_FREE) {
      try { free ??= pickAutoFree(await listVisionModels()); } catch { free = []; }
      free.forEach((id) => chain.push({ provider: 'openrouter', model: id }));
    } else chain.push(r);
  }
  return chain.filter((r, i) => chain.findIndex((x) => x.provider === r.provider && x.model === r.model) === i);
}

export async function extractRecords(env: Env, image: { mime: string; base64: string }, known: string[], chain: ModelRef[], strict: boolean): Promise<{ records: Extracted[]; rejected: number; usedModel: string }> {
  if (!chain.length) throw new Error('No AI model is available. Open Settings and choose one.');
  const errors: string[] = [];
  for (const r of chain) {
    try {
      if (!hasKey(env, r.provider)) throw new Error(`${PROVIDER_LABEL[r.provider]} key (${KEY_NAME[r.provider]}) is not set.`);
      const out = r.provider === 'openrouter' ? await extractViaOpenRouter(env, r.model, image, known, strict)
        : r.provider === 'anthropic' ? await extractViaAnthropic(env, r.model, image, known)
        : await extractFromImage(env, image, known, r.model);
      return { ...out, usedModel: `${r.provider}:${r.model}` };
    } catch (e) { errors.push(`${r.model}: ${e instanceof Error ? e.message : 'failed'}`); }
  }
  throw new Error(chain.length === 1 ? errors[0] : `All ${chain.length} models failed. ${errors.slice(-2).join(' | ')}`);
}

/** Text-only connectivity check (checks key, credit and model name; it does not test image reading). */
export async function pingModel(env: Env, r: ModelRef): Promise<string> {
  if (!hasKey(env, r.provider)) throw new Error(`${PROVIDER_LABEL[r.provider]} key (${KEY_NAME[r.provider]}) is not set.`);
  let res: Response;
  if (r.provider === 'openrouter') {
    const id = r.model === AUTO_FREE ? pickAutoFree(await listVisionModels(), 1)[0] : r.model;
    if (!id) throw new Error('No free vision model is listed right now.');
    res = await fetch('https://openrouter.ai/api/v1/chat/completions', { method: 'POST', headers: { Authorization: `Bearer ${env.OPENROUTER_API_KEY}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: id, max_tokens: 8, messages: [{ role: 'user', content: 'Reply with OK.' }] }) });
    if (res.ok) return `Connected. Model: ${id}`;
  } else if (r.provider === 'anthropic') {
    res = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'x-api-key': env.ANTHROPIC_API_KEY!, 'anthropic-version': '2023-06-01', 'Content-Type': 'application/json' }, body: JSON.stringify({ model: r.model, max_tokens: 8, messages: [{ role: 'user', content: 'Reply with OK.' }] }) });
    if (res.ok) return `Connected. Model: ${r.model}`;
  } else {
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${r.model}:generateContent`, { method: 'POST', headers: { 'x-goog-api-key': env.GEMINI_API_KEY!, 'Content-Type': 'application/json' }, body: JSON.stringify({ contents: [{ parts: [{ text: 'Reply with OK.' }] }] }) });
    if (res.ok) return `Connected. Model: ${r.model}`;
  }
  throw new Error(res.status === 401 || res.status === 403 ? 'The key was rejected.' : res.status === 402 ? 'No credit left on this account.' : res.status === 404 ? 'Model not found.' : `The service returned an error (${res.status}).`);
}
