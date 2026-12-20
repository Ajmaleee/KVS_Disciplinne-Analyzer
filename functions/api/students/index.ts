import type { Env } from '../../_lib/env';
import { json } from '../../_lib/http';
import { queryDocs } from '../../_lib/firestore';
import { normaliseName } from '../../../shared/validate';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const q = normaliseName(new URL(request.url).searchParams.get('q') ?? '');
  try {
    let students = await queryDocs(env, 'students', { orderBy: { field: 'totalRecordedIncidents', desc: true }, limit: 2000 });
    if (q) {
      const tokens = q.split(' ');
      students = students.filter((s) => tokens.every((t) => `${s.normalisedName} ${s.class}${String(s.section ?? '').toLowerCase()} ${s.class} ${String(s.section ?? '').toLowerCase()}`.includes(t)));
    }
    return json({ students: students.slice(0, 100), total: students.length });
  } catch { return json({ error: 'Could not load students. Try again.' }, 503); }
};
