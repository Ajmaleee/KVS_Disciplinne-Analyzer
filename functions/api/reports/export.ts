import type { Env } from '../../_lib/env';
import { json } from '../../_lib/http';
import { parseRange } from '../../_lib/range';
import { loadSettings } from '../../_lib/settings';
import { buildReport } from '../../_lib/report';
import { fetchRecords } from '../../_lib/data';
import { toCsv, toXlsx, type ExportRow } from '../../_lib/export';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const url = new URL(request.url), range = parseRange(url), format = url.searchParams.get('format');
  if (!range || (format !== 'csv' && format !== 'xlsx')) return json({ error: 'Choose a valid date range and format.' }, 400);
  try {
    // Only records inside the selected period are exported.
    const rows = (await fetchRecords(env, range, ['originalReason', 'confidence'])).sort((a, b) => a.caughtDate.localeCompare(b.caughtDate)) as unknown as ExportRow[];
    const name = `discipline-records-${range.from}_${range.to}.${format}`;
    const headers = { 'Cache-Control': 'no-store', 'Content-Disposition': `attachment; filename="${name}"` };
    if (format === 'csv') return new Response(toCsv(rows), { headers: { ...headers, 'Content-Type': 'text/csv; charset=utf-8' } });
    const bytes = toXlsx(rows, await buildReport(env, await loadSettings(env), range));
    return new Response(bytes as BodyInit, { headers: { ...headers, 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' } });
  } catch { return json({ error: 'Could not create the export. Try again.' }, 503); }
};
