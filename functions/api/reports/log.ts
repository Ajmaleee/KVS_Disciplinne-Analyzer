import type { Env } from '../../_lib/env';
import { json } from '../../_lib/http';
import { queryDocs } from '../../_lib/firestore';

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  try { return json({ logs: await queryDocs(env, 'reportLog', { orderBy: { field: 'generatedAt', desc: true }, limit: 50 }) }); }
  catch { return json({ error: 'Could not load the report log. Try again.' }, 503); }
};
