import type { Env } from '../../_lib/env';
import { json } from '../../_lib/http';
import { listVisionModels } from '../../_lib/openrouter';

export const onRequestGet: PagesFunction<Env> = async () => {
  try { return json({ models: await listVisionModels() }); }
  catch (e) { return json({ error: e instanceof Error ? e.message : 'Could not load models.' }, 502); }
};
