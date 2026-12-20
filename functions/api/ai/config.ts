import type { Env } from '../../_lib/env';
import { json } from '../../_lib/http';
import { audit, commit, wUpsert } from '../../_lib/firestore';
import { isRateLimited, recordFailure } from '../../_lib/auth';
import { secretsMatch } from '../../_lib/crypto';
import { hasKey, keyStatus, loadAiConfig } from '../../_lib/vision';
import { CLAUDE_PRESETS, KEY_NAME, PROVIDER_LABEL, validateAiConfig } from '../../../shared/ai';

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  try { return json({ config: await loadAiConfig(env), keys: keyStatus(env), claudePresets: CLAUDE_PRESETS }); }
  catch { return json({ error: 'Could not load the AI settings.' }, 503); }
};

/** Changing the model changes cost and where student text is sent, so it needs the administrator key. */
export const onRequestPut: PagesFunction<Env> = async ({ request, env }) => {
  let b: { config?: unknown; adminKey?: unknown };
  try { b = (await request.json()) as typeof b; } catch { return json({ error: 'Invalid request.' }, 400); }
  const v = validateAiConfig(b.config);
  if (!v.ok) return json({ error: v.error }, 400);
  const cfg = v.ok;
  for (const r of [cfg.primary, cfg.fallback]) if (r && !hasKey(env, r.provider)) return json({ error: `${PROVIDER_LABEL[r.provider]} is not available yet. Add the ${KEY_NAME[r.provider]} secret in Cloudflare first.` }, 400);
  const ip = `admin:${request.headers.get('CF-Connecting-IP') ?? 'unknown'}`;
  try {
    if (await isRateLimited(env, ip)) return json({ error: 'Too many attempts. Try again later.' }, 429);
    if (!env.ADMIN_KEY || typeof b.adminKey !== 'string' || !(await secretsMatch(b.adminKey, env.ADMIN_KEY))) { await recordFailure(env, ip); return json({ error: 'The administrator key is not correct.' }, 403); }
    await commit(env, [wUpsert(env, 'system/ai', { json: JSON.stringify(cfg), updatedAt: new Date().toISOString() })]);
    await audit(env, 'ai.config', `${cfg.primary.provider}:${cfg.primary.model}`);
    return json({ config: cfg });
  } catch { return json({ error: 'Could not save. Nothing was changed.' }, 503); }
};
