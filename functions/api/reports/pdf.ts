import type { Env } from '../../_lib/env';
import { json } from '../../_lib/http';
import { parseRange } from '../../_lib/range';
import { loadSettings } from '../../_lib/settings';
import { buildReport } from '../../_lib/report';
import { reportPdf } from '../../_lib/pdf';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const range = parseRange(new URL(request.url));
  if (!range) return json({ error: 'Choose a valid date range that is not in the future.' }, 400);
  try {
    const bytes = await reportPdf(await buildReport(env, await loadSettings(env), range));
    return new Response(bytes as BodyInit, { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="discipline-report-${range.from}_${range.to}.pdf"`, 'Cache-Control': 'no-store' } });
  } catch { return json({ error: 'Could not create the PDF. Try again.' }, 503); }
};
