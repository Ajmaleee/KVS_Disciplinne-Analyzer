import type { Env } from '../../_lib/env';
import { json } from '../../_lib/http';
import { parseRange } from '../../_lib/range';
import { loadSettings } from '../../_lib/settings';
import { buildReport, emailHtml, subject } from '../../_lib/report';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const range = parseRange(new URL(request.url));
  if (!range) return json({ error: 'Choose a valid date range that is not in the future.' }, 400);
  try {
    const settings = await loadSettings(env);
    const report = await buildReport(env, settings, range);
    return json({ report, subject: subject(report), html: emailHtml(report, settings.attachPdf), recipient: settings.principalEmail });
  } catch { return json({ error: 'Could not build the report. Try again.' }, 503); }
};
