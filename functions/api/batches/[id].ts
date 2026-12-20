import type { Env } from '../../_lib/env';
import { json } from '../../_lib/http';
import { getDoc, queryDocs } from '../../_lib/firestore';

export const onRequestGet: PagesFunction<Env, 'id'> = async ({ params, env }) => {
  const id = String(params.id);
  if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ error: 'Upload not found.' }, 404);
  try {
    const [batch, records] = await Promise.all([getDoc(env, `uploadBatches/${id}`), queryDocs(env, 'records', { filters: [{ field: 'batchId', op: 'EQUAL', value: id }] })]);
    return batch ? json({ batch, records }) : json({ error: 'Upload not found.' }, 404);
  } catch { return json({ error: 'Could not load this upload. Try again.' }, 503); }
};
