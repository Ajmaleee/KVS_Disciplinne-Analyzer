import type { Env } from '../_lib/env';
import { json } from '../_lib/http';
import { queryDocs } from '../_lib/firestore';
import { fetchRecords } from '../_lib/data';
import { loadSettings } from '../_lib/settings';
import { computeInsights } from '../../shared/insights';
import { addDays, isDate, todayIST, weekStart } from '../../shared/periods';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const u = new URL(request.url), today = todayIST();
  const from = u.searchParams.get('from') ?? addDays(today, -90), to = u.searchParams.get('to') ?? today;
  if (!isDate(from) || !isDate(to) || from > to) return json({ error: 'Choose a valid date range.' }, 400);
  const windowStart = addDays(weekStart(today), -7 * 11); // the 12-week window used by calendars, trends and awards
  try {
    const [raw, students, settings] = await Promise.all([
      fetchRecords(env, { from: from < windowStart ? from : windowStart, to: today }),
      queryDocs(env, 'students', { select: ['firstRecordedAt'], limit: 5000 }),
      loadSettings(env),
    ]);
    const firstSeen = new Map(students.map((s) => [s._id, String(s.firstRecordedAt)]));
    const ins = computeInsights(raw, { from, to, today, firstSeen, dedupe: u.searchParams.get('dedupe') === '1' });
    if (!settings.showDefaulterOfWeek) { // awards switched off: send no student names for them
      const strip = <T extends { defaulters: unknown[] }>(a: T): T => ({ ...a, defaulters: [] });
      ins.awards = { current: strip(ins.awards.current), last: strip(ins.awards.last), history: ins.awards.history.map(strip) };
    }
    return json({ insights: ins, showAwards: settings.showDefaulterOfWeek, range: { from, to } });
  } catch { return json({ error: 'Could not load analytics. Try again.' }, 503); }
};
