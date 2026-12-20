import type { Env } from '../_lib/env';
import { json } from '../_lib/http';
import { countDocs, queryDocs } from '../_lib/firestore';
import { fetchRecords } from '../_lib/data';
import { computeStats } from '../../shared/analytics';
import { addDays, isDate, monthStart, todayIST, weekStart } from '../../shared/periods';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const u = new URL(request.url);
  const today = todayIST();
  const from = u.searchParams.get('from') ?? today, to = u.searchParams.get('to') ?? today;
  if (!isDate(from) || !isDate(to) || from > to) return json({ error: 'Choose a valid date range.' }, 400);
  const dedupe = u.searchParams.get('dedupe') === '1';
  const between = (a: string, b: string) => [{ field: 'caughtDate', op: 'GREATER_THAN_OR_EQUAL' as const, value: a }, { field: 'caughtDate', op: 'LESS_THAN_OR_EQUAL' as const, value: b }];
  try {
    const [records, t, w, m, all, students, dups, logs, recent] = await Promise.all([
      fetchRecords(env, { from, to }),
      countDocs(env, 'records', between(today, today)),
      countDocs(env, 'records', between(weekStart(today), today)),
      countDocs(env, 'records', between(monthStart(today), today)),
      countDocs(env, 'records'),
      countDocs(env, 'students'),
      countDocs(env, 'records', [{ field: 'duplicateStatus', op: 'EQUAL', value: 'possible_duplicate' }]),
      queryDocs(env, 'reportLog', { orderBy: { field: 'generatedAt', desc: true }, limit: 5 }),
      queryDocs(env, 'records', { orderBy: { field: 'createdAt', desc: true }, limit: 10, select: ['studentName', 'class', 'section', 'reason', 'caughtDate', 'duplicateStatus', 'uncertain', 'studentId'] }),
    ]);
    const lastScheduled = logs.find((l) => l.kind === 'scheduled');
    return json({
      range: { from, to }, stats: computeStats(records, dedupe),
      totals: { today: t, week: w, month: m, allTime: all, uniqueStudents: students, possibleDuplicates: dups },
      recent, reportAlert: lastScheduled && lastScheduled.status === 'failed' ? { from: lastScheduled.from, to: lastScheduled.to, error: lastScheduled.error } : null,
      yesterday: addDays(today, -1),
    });
  } catch { return json({ error: 'Could not load statistics. Try again.' }, 503); }
};
