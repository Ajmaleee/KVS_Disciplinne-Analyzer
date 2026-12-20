import type { Env } from '../_lib/env';
import { json } from '../_lib/http';
import { audit } from '../_lib/firestore';
import { loadSettings, saveSettings, validateSettings } from '../_lib/settings';
import type { Settings } from '../../shared/types';

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  try { return json({ settings: await loadSettings(env) }); } catch { return json({ error: 'Could not load settings.' }, 503); }
};
export const onRequestPut: PagesFunction<Env> = async ({ request, env }) => {
  let body: Partial<Settings>;
  try { body = (await request.json()) as Partial<Settings>; } catch { return json({ error: 'Invalid request.' }, 400); }
  const v = validateSettings(body);
  if (v.error) return json({ error: v.error }, 400);
  try { await saveSettings(env, v.ok!); await audit(env, "settings.update"); return json({ settings: v.ok }); }
  catch { return json({ error: 'Could not save settings. Nothing was changed.' }, 503); }
};
