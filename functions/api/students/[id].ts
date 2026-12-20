import type { Env } from '../../_lib/env';
import { json } from '../../_lib/http';
import { getDoc, queryDocs } from '../../_lib/firestore';

export const onRequestGet: PagesFunction<Env, 'id'> = async ({ params, env }) => {
  const id = String(params.id);
  if (!/^[0-9a-f]{20}$/.test(id)) return json({ error: 'Student not found.' }, 404);
  try {
    const [student, records] = await Promise.all([getDoc(env, `students/${id}`), queryDocs(env, 'records', { filters: [{ field: 'studentId', op: 'EQUAL', value: id }] })]);
    if (!student) return json({ error: 'Student not found.' }, 404);
    records.sort((a, b) => String(b.caughtDate).localeCompare(String(a.caughtDate)));
    return json({ student, records });
  } catch { return json({ error: 'Could not load this student. Try again.' }, 503); }
};
