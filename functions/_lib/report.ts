import type { Env } from './env';
import { fetchRecords } from './data';
import { computeStats, type SlimRecord, type Stats } from '../../shared/analytics';
import { award, compareBy, heatmap, reasonShare, repeatHistogram, weekdayCompare, type Award, type Cmp, type Share } from '../../shared/insights';
import { pctChange, prettyDate, prettyRange, priorRange, weekStart, addDays, type Range } from '../../shared/periods';
import { categoryColor } from '../../shared/colors';
import type { Settings } from '../../shared/types';

export interface ReportInsights {
  share: Share[]; weekday: { day: string; current: number; previous: number }[]; reasons: Cmp[]; classes: Cmp[];
  heat: ReturnType<typeof heatmap>; hist: ReturnType<typeof repeatHistogram>; award: Award; isWeek: boolean; showAward: boolean;
}
export interface ReportData {
  school: string; range: Range; previous: Range; generatedAt: string;
  current: Stats; prev: Stats; diff: number; pct: number | null; includeStudents: boolean; insights: ReportInsights;
}
const rOf = (r: SlimRecord) => r.reason ?? 'Not readable';
const cOf = (r: SlimRecord) => r.class ?? 'Unknown';

export function reportInsights(cur: SlimRecord[], prev: SlimRecord[], range: Range, showAward: boolean): ReportInsights {
  return {
    share: reasonShare(cur), weekday: weekdayCompare(cur, prev), reasons: compareBy(cur, prev, rOf),
    classes: compareBy(cur, prev, cOf, (a, b) => (a === 'Unknown' ? 1 : b === 'Unknown' ? -1 : +a - +b)),
    heat: heatmap(cur), hist: repeatHistogram(cur), award: award(cur, range.from, range.to),
    isWeek: weekStart(range.from) === range.from && addDays(range.from, 6) === range.to, showAward,
  };
}

/** One shared builder used by the scheduled Worker and the Reports page. */
export async function buildReport(env: Env, settings: Settings, range: Range): Promise<ReportData> {
  const previous = priorRange(range);
  const recs = await fetchRecords(env, { from: previous.from, to: range.to });
  const curR = recs.filter((r) => r.caughtDate >= range.from), prevR = recs.filter((r) => r.caughtDate <= previous.to);
  const current = computeStats(curR), prev = computeStats(prevR);
  return {
    school: settings.schoolName, range, previous, generatedAt: new Date().toISOString(), current, prev,
    diff: current.entries - prev.entries, pct: pctChange(current.entries, prev.entries), includeStudents: settings.includeStudentNames,
    insights: reportInsights(curR, prevR, range, settings.showDefaulterOfWeek),
  };
}

export const subject = (r: ReportData, test = false) =>
  `${test ? '[TEST] ' : ''}Weekly School Discipline Report | ${r.school} | ${prettyDate(r.range.from)} - ${prettyDate(r.range.to)}`;
export const changeText = (r: ReportData) =>
  `${r.diff > 0 ? '+' : ''}${r.diff} (${r.pct === null ? 'no percentage: previous period had 0 entries' : `${r.pct > 0 ? '+' : ''}${r.pct}%`})`;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const BAR_H = 'height:10px;line-height:10px;font-size:1px';
const bar = (pct: number, color: string) => pct <= 0 ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="${BAR_H}">&nbsp;</td></tr></table>` : `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td width="${Math.max(pct > 0 ? 1 : 0, Math.round(pct))}%" bgcolor="${color}" style="${BAR_H}">&nbsp;</td><td style="${BAR_H}">&nbsp;</td></tr></table>`;
const arrow = (d: number) => (d > 0 ? `▲ ${d}` : d < 0 ? `▼ ${-d}` : '–');
const th = 'padding:6px 4px;border-bottom:2px solid #E6E2D8;text-align:left;font-size:12px;color:#6B7280;font-weight:600';
const td = 'padding:6px 4px;border-bottom:1px solid #E6E2D8;font-size:13px';
const h2 = (t: string) => `<h2 style="font-size:15px;margin:26px 0 8px;border-left:4px solid #F2B705;padding-left:8px">${esc(t)}</h2>`;

/** Aggregates only. Student names stay in the PDF attachment or the signed-in dashboard, never in the email body. */
export function emailHtml(r: ReportData, hasPdf: boolean): string {
  const c = r.current, i = r.insights;
  const row = (a: string, b: string) => `<tr><td style="${td};color:#4A5057">${esc(a)}</td><td style="${td};text-align:right;font-weight:600">${esc(b)}</td></tr>`;
  const empty = c.entries === 0 ? '<p style="margin:16px 0;color:#4A5057">No defaulter entries were recorded in this period.</p>' : '';
  const maxR = Math.max(1, ...i.reasons.map((x) => Math.max(x.current, x.previous)));
  const stacked = i.share.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 4px"><tr>${i.share.map((s) => `<td width="${Math.max(1, Math.round(s.share))}%" bgcolor="${categoryColor(s.reason)}" style="${BAR_H}" title="${esc(s.reason)}">&nbsp;</td>`).join('')}</tr></table>` : '';
  const reasonRows = i.reasons.map((x) => `<tr><td style="${td};width:34%"><span style="display:inline-block;width:9px;height:9px;background:${categoryColor(x.key)};margin-right:6px"></span>${esc(x.key)}</td>
    <td style="${td}">${bar((x.current / maxR) * 100, categoryColor(x.key))}</td><td style="${td};text-align:right;font-weight:600;width:8%">${x.current}</td>
    <td style="${td};text-align:right;color:#6B7280;width:8%">${x.previous}</td><td style="${td};text-align:right;width:14%;color:${x.diff > 0 ? '#B3261E' : x.diff < 0 ? '#2E7D32' : '#6B7280'}">${arrow(x.diff)}</td></tr>`).join('');
  const maxD = Math.max(1, ...i.weekday.map((d) => Math.max(d.current, d.previous)));
  const dayRows = i.weekday.map((d) => `<tr><td style="${td};width:12%">${d.day}</td><td style="${td}">${bar((d.current / maxD) * 100, '#F2B705')}${bar((d.previous / maxD) * 100, '#CFC9BA')}</td><td style="${td};text-align:right;width:16%">${d.current} <span style="color:#6B7280">/ ${d.previous}</span></td></tr>`).join('');
  const maxC = Math.max(1, ...i.classes.map((x) => x.current));
  const classRows = i.classes.map((x) => `<tr><td style="${td};width:22%">${x.key === 'Unknown' ? 'Not readable' : `Class ${esc(x.key)}`}</td><td style="${td}">${bar((x.current / maxC) * 100, '#F2B705')}</td><td style="${td};text-align:right;width:8%;font-weight:600">${x.current}</td><td style="${td};text-align:right;width:14%;color:#6B7280">${arrow(x.diff)}</td></tr>`).join('');
  const topCls = i.award.topClass, topRea = i.award.topReason, lead = i.award.defaulters[0];
  const label = i.isWeek ? 'Week' : 'Period';
  const fun = i.showAward ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FFF4CC;border:1px solid #F2B705;margin:10px 0"><tr><td style="padding:12px 14px;font-size:13px">
    <b>Defaulter of the ${label}:</b> ${lead ? `a student recorded <b>${lead.entries} times</b> on ${lead.days} day${lead.days > 1 ? 's' : ''}${i.award.defaulters.length > 1 ? ` (${i.award.defaulters.length}-way tie)` : ''}${hasPdf && r.includeStudents ? ' (name in the attached PDF)' : ''}` : 'nobody was recorded more than once. A quiet one.'}<br>
    <b>Class of the ${label}:</b> ${topCls ? `Class ${esc(topCls.class)} (${topCls.entries} entries)` : 'none'} &nbsp;·&nbsp; <b>Reason of the ${label}:</b> ${topRea ? `${esc(topRea.reason)} (${topRea.entries})` : 'none'}</td></tr></table>` : '';
  return `<!doctype html><html><body style="margin:0;background:#FAF8F3;font-family:Arial,Helvetica,sans-serif;color:#23272B">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="640" cellpadding="0" cellspacing="0" style="max-width:640px;background:#fff;border:1px solid #E6E2D8">
<tr><td style="border-top:4px solid #F2B705;padding:24px 28px 8px"><div style="font-size:13px;color:#6B7280">${esc(r.school)}</div>
<h1 style="margin:4px 0 0;font-size:22px">Weekly School Discipline Report</h1>
<div style="font-size:14px;color:#4A5057;margin-top:6px">Reporting period: ${esc(prettyRange(r.range))}</div></td></tr>
<tr><td style="padding:8px 28px 20px">${empty}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:8px">
${row('Recorded entries', String(c.entries))}${row('Unique students recorded', String(c.uniqueStudents))}${row('Classes represented', String(c.classesRepresented))}${row('Possible duplicate entries', String(c.possibleDuplicates))}
${row(`Previous period (${prettyRange(r.previous)})`, String(r.prev.entries))}${row('Change in recorded entries', changeText(r))}
${row('Students recorded more than once', i.hist.repeatRate === null ? 'none recorded' : `${i.hist.repeatStudents} of ${i.hist.students} (${i.hist.repeatRate}%)`)}</table>
${fun}
${c.entries ? `${h2('Categories: this period vs previous')}${stacked}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><th style="${th}">Category</th><th style="${th}"></th><th style="${th};text-align:right">Now</th><th style="${th};text-align:right">Before</th><th style="${th};text-align:right">Change</th></tr>${reasonRows}</table>
${h2('By day of the week (yellow = this period, grey = previous)')}<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${dayRows}</table>
${h2('Entries by class (change vs previous)')}<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${classRows}</table>` : ''}
<p style="font-size:12px;color:#6B7280;margin-top:22px">These figures count only students who were recorded as defaulters. They do not measure overall uniform compliance. ${hasPdf ? 'Student-level details and more charts are in the attached PDF.' : 'Student-level details are available in the signed-in dashboard.'}</p>
</td></tr></table>
<div style="font-size:11px;color:#6B7280;margin-top:12px">Generated ${esc(prettyDate(r.generatedAt.slice(0, 10)))} by KVS Discipline Analytics</div>
</td></tr></table></body></html>`;
}
