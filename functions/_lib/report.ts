import type { Env } from './env';
import { fetchRecords } from './data';
import { computeStats, type Stats } from '../../shared/analytics';
import { pctChange, prettyDate, prettyRange, priorRange, type Range } from '../../shared/periods';
import type { Settings } from '../../shared/types';

export interface ReportData {
  school: string; range: Range; previous: Range; generatedAt: string;
  current: Stats; prev: Stats; diff: number; pct: number | null; includeStudents: boolean;
}

/** One shared builder used by the scheduled Worker and the Reports page. */
export async function buildReport(env: Env, settings: Settings, range: Range): Promise<ReportData> {
  const previous = priorRange(range);
  const recs = await fetchRecords(env, { from: previous.from, to: range.to });
  const current = computeStats(recs.filter((r) => r.caughtDate >= range.from));
  const prev = computeStats(recs.filter((r) => r.caughtDate <= previous.to));
  return {
    school: settings.schoolName, range, previous, generatedAt: new Date().toISOString(), current, prev,
    diff: current.entries - prev.entries, pct: pctChange(current.entries, prev.entries), includeStudents: settings.includeStudentNames,
  };
}

export const subject = (r: ReportData, test = false) =>
  `${test ? '[TEST] ' : ''}Weekly School Discipline Report | ${r.school} | ${prettyDate(r.range.from)} - ${prettyDate(r.range.to)}`;

export const changeText = (r: ReportData) =>
  `${r.diff > 0 ? '+' : ''}${r.diff} (${r.pct === null ? 'no percentage: previous period had 0 entries' : `${r.pct > 0 ? '+' : ''}${r.pct}%`})`;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Aggregates only. Student-level detail stays in the PDF attachment or the signed-in dashboard. */
export function emailHtml(r: ReportData, hasPdf: boolean): string {
  const c = r.current;
  const row = (a: string, b: string) => `<tr><td style="padding:6px 0;border-bottom:1px solid #E6E2D8;color:#4A5057">${esc(a)}</td><td style="padding:6px 0;border-bottom:1px solid #E6E2D8;text-align:right;font-weight:600">${esc(b)}</td></tr>`;
  const classes = c.byClass.map((x) => row(x.class === 'Unknown' ? 'Class not readable' : `Class ${x.class}`, String(x.entries))).join('');
  const reasons = c.byReason.slice(0, 8).map((x) => row(x.reason, String(x.entries))).join('');
  const empty = c.entries === 0 ? '<p style="margin:16px 0;color:#4A5057">No defaulter entries were recorded in this period.</p>' : '';
  return `<!doctype html><html><body style="margin:0;background:#FAF8F3;font-family:Arial,Helvetica,sans-serif;color:#23272B">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;background:#fff;border:1px solid #E6E2D8">
<tr><td style="border-top:4px solid #F2B705;padding:24px 28px 8px"><div style="font-size:13px;color:#6B7280">${esc(r.school)}</div>
<h1 style="margin:4px 0 0;font-size:22px">Weekly School Discipline Report</h1>
<div style="font-size:14px;color:#4A5057;margin-top:6px">Reporting period: ${esc(prettyRange(r.range))}</div></td></tr>
<tr><td style="padding:8px 28px 20px">${empty}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;margin-top:8px">
${row('Recorded entries', String(c.entries))}${row('Unique students recorded', String(c.uniqueStudents))}${row('Classes represented', String(c.classesRepresented))}${row('Possible duplicate entries', String(c.possibleDuplicates))}
${row(`Previous period (${prettyRange(r.previous)})`, String(r.prev.entries))}${row('Change in recorded entries', changeText(r))}</table>
${c.entries ? `<h2 style="font-size:15px;margin:22px 0 6px">Entries by class</h2><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px">${classes}</table>
<h2 style="font-size:15px;margin:22px 0 6px">Most common reasons</h2><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px">${reasons}</table>` : ''}
<p style="font-size:12px;color:#6B7280;margin-top:22px">These figures count only students who were recorded as defaulters. They do not measure overall uniform compliance. ${hasPdf ? 'Student-level details are in the attached PDF.' : 'Student-level details are available in the signed-in dashboard.'}</p>
</td></tr></table>
<div style="font-size:11px;color:#6B7280;margin-top:12px">Generated ${esc(prettyDate(r.generatedAt.slice(0, 10)))} by KVS Discipline Analytics</div>
</td></tr></table></body></html>`;
}
