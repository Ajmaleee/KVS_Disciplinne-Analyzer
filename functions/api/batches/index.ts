import type { Env } from '../../_lib/env';
import { json } from '../../_lib/http';
import { queryDocs } from '../../_lib/firestore';

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  try { return json({ batches: await queryDocs(env, 'uploadBatches', { orderBy: { field: 'uploadedAt', desc: true }, limit: 100 }) }); }
  catch { return json({ error: 'Could not load upload history. Try again.' }, 503); }
};
