import type { Env } from '../../_lib/env';
import { json } from '../../_lib/http';
import { validateAiConfig } from '../../../shared/ai';
import { pingModel } from '../../_lib/vision';

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  let b: { provider?: unknown; model?: unknown };
  try { b = (await request.json()) as typeof b; } catch { return json({ error: 'Invalid request.' }, 400); }
  const v = validateAiConfig({ primary: { provider: b.provider, model: b.model } });
  if (!v.ok) return json({ error: v.error }, 400);
  try { return json({ ok: true, note: await pingModel(env, v.ok.primary) }); }
  catch (e) { return json({ ok: false, error: e instanceof Error ? e.message : 'Test failed.' }, 200); }
};
