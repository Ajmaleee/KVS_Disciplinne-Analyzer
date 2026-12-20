import type { Env } from '../../_lib/env';
import { json } from '../../_lib/http';
import { isDate, todayIST, weekStart } from '../../../shared/periods';
import { sendReport } from '../../_lib/send';

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  let b: { from?: string; to?: string; kind?: string };
  try { b = (await request.json()) as typeof b; } catch { return json({ error: 'Invalid request.' }, 400); }
  if (!isDate(b.from) || !isDate(b.to) || b.from > b.to || b.to > todayIST()) return json({ error: 'Choose a valid date range that is not in the future.' }, 400);
  const kind = b.kind === 'test' ? 'test' : b.kind === 'scheduled' ? 'scheduled' : 'manual';
  // "scheduled" here means retrying a weekly report, so it must be a full Monday to Sunday week.
  if (kind === 'scheduled' && (weekStart(b.from) !== b.from || b.to <= b.from)) return json({ error: 'Weekly retries must cover a Monday to Sunday week.' }, 400);
  const result = await sendReport(env, { from: b.from, to: b.to }, kind);
  return json(result, result.status === 'failed' ? 502 : 200);
};
