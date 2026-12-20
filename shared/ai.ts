export type Provider = 'openrouter' | 'anthropic' | 'gemini';
export interface ModelRef { provider: Provider; model: string }
export interface AiConfig { primary: ModelRef; fallback: ModelRef | null; privacyStrict: boolean }

/** Sentinel: at upload time, use the best currently available free vision models on OpenRouter. Survives model retirements. */
export const AUTO_FREE = 'auto-free';
export const DEFAULT_AI_CONFIG: AiConfig = { primary: { provider: 'openrouter', model: AUTO_FREE }, fallback: null, privacyStrict: false };

export const PROVIDER_LABEL: Record<Provider, string> = { openrouter: 'OpenRouter', anthropic: 'Claude API', gemini: 'Gemini API' };
export const KEY_NAME: Record<Provider, string> = { openrouter: 'OPENROUTER_API_KEY', anthropic: 'ANTHROPIC_API_KEY', gemini: 'GEMINI_API_KEY' };
export const CLAUDE_PRESETS = [
  { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5', note: 'Balanced' },
  { id: 'claude-opus-5-5', label: 'Claude Opus 5.5', note: 'Most accurate' },
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5', note: 'Fastest, lowest cost' },
];
export const GEMINI_DEFAULT = 'gemini-2.5-flash';

const MODEL_ID = /^[A-Za-z0-9._:/-]{1,100}$/;
const PROVIDERS = new Set<string>(['openrouter', 'anthropic', 'gemini']);

function ref(x: unknown, allowAuto: boolean): ModelRef | string {
  const r = x as Partial<ModelRef> | null;
  if (!r || typeof r.provider !== 'string' || !PROVIDERS.has(r.provider) || typeof r.model !== 'string' || !MODEL_ID.test(r.model)) return 'Choose a valid provider and model.';
  if (r.model === AUTO_FREE && !(allowAuto && r.provider === 'openrouter')) return 'Automatic free selection is only available with OpenRouter.';
  return { provider: r.provider as Provider, model: r.model };
}
export function validateAiConfig(x: unknown): { ok: AiConfig; error?: undefined } | { error: string; ok?: undefined } {
  const c = x as Partial<AiConfig> | null;
  if (!c || typeof c !== 'object') return { error: 'Invalid configuration.' };
  const primary = ref(c.primary, true);
  if (typeof primary === 'string') return { error: primary };
  let fallback: ModelRef | null = null;
  if (c.fallback) { const f = ref(c.fallback, true); if (typeof f === 'string') return { error: f }; fallback = f; }
  return { ok: { primary, fallback, privacyStrict: c.privacyStrict === true } };
}
