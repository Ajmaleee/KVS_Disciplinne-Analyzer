import { addDays, pctChange, weekStart } from './periods';
import type { SlimRecord } from './analytics';

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const dayIndex = (d: string) => (new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7;
const reasonOf = (r: SlimRecord) => r.reason ?? 'Not readable';
const classOf = (r: SlimRecord) => r.class ?? 'Unknown';
const clsSort = (a: string, b: string) => (a === 'Unknown' ? 1 : b === 'Unknown' ? -1 : +a - +b);
const bump = (m: Map<string, number>, k: string, n = 1) => m.set(k, (m.get(k) ?? 0) + n);
const count = (recs: SlimRecord[], f: (r: SlimRecord) => string) => { const m = new Map<string, number>(); recs.forEach((r) => bump(m, f(r))); return m; };
const desc = (m: Map<string, number>) => [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
const inRange = (recs: SlimRecord[], from: string, to: string) => recs.filter((r) => r.caughtDate >= from && r.caughtDate <= to);
const nonDup = (recs: SlimRecord[]) => recs.filter((r) => r.duplicateStatus !== 'possible_duplicate');
const md = (d: string) => d.slice(5);

export interface Share { reason: string; entries: number; share: number }
export function reasonShare(recs: SlimRecord[]): Share[] {
  const total = recs.length || 1;
  return desc(count(recs, reasonOf)).map(([reason, entries]) => ({ reason, entries, share: Math.round((entries / total) * 1000) / 10 }));
}
export const weekdayTotals = (recs: SlimRecord[]) => { const a = Array(7).fill(0); recs.forEach((r) => a[dayIndex(r.caughtDate)]++); return DAYS.map((day, i) => ({ day, entries: a[i] as number })); };
export const weekdayCompare = (cur: SlimRecord[], prev: SlimRecord[]) => { const c = weekdayTotals(cur), p = weekdayTotals(prev); return DAYS.map((day, i) => ({ day, current: c[i].entries, previous: p[i].entries })); };

export interface Cmp { key: string; current: number; previous: number; diff: number }
export function compareBy(cur: SlimRecord[], prev: SlimRecord[], f: (r: SlimRecord) => string, sort?: (a: string, b: string) => number): Cmp[] {
  const c = count(cur, f), p = count(prev, f), keys = [...new Set([...c.keys(), ...p.keys()])];
  const rows = keys.map((key) => ({ key, current: c.get(key) ?? 0, previous: p.get(key) ?? 0, diff: (c.get(key) ?? 0) - (p.get(key) ?? 0) }));
  return sort ? rows.sort((a, b) => sort(a.key, b.key)) : rows.sort((a, b) => b.current + b.previous - (a.current + a.previous) || a.key.localeCompare(b.key));
}

export function heatmap(recs: SlimRecord[], maxReasons = 8) {
  const top = desc(count(recs, reasonOf)).map(([r]) => r);
  const reasons = top.length > maxReasons ? [...top.slice(0, maxReasons - 1), 'Other'] : top;
  const classes = [...new Set(recs.map(classOf))].sort(clsSort);
  const cells = classes.map(() => reasons.map(() => 0));
  recs.forEach((r) => { const ri = reasons.indexOf(reasonOf(r)); cells[classes.indexOf(classOf(r))][ri === -1 ? reasons.length - 1 : ri]++; });
  return { classes, reasons, cells, max: Math.max(0, ...cells.flat()) };
}

export function repeatHistogram(recs: SlimRecord[]) {
  const per = new Map<string, number>(); recs.forEach((r) => r.studentId && bump(per, r.studentId));
  const b = [0, 0, 0, 0, 0]; per.forEach((n) => b[Math.min(n, 5) - 1]++);
  const students = per.size, repeat = [...per.values()].filter((n) => n > 1).length;
  return { buckets: ['1', '2', '3', '4', '5+'].map((bucket, i) => ({ bucket, students: b[i] })), students, repeatStudents: repeat, repeatRate: students ? Math.round((repeat / students) * 1000) / 10 : null };
}

interface Who { studentId: string; name: string; class: string | null; section: string | null }
export function topByWeeks(recs: SlimRecord[], n = 8) {
  const per = new Map<string, Who & { weeks: Set<string>; entries: number }>();
  for (const r of recs) if (r.studentId) {
    const s = per.get(r.studentId) ?? { studentId: r.studentId, name: r.studentName ?? '', class: r.class, section: r.section, weeks: new Set<string>(), entries: 0 };
    s.weeks.add(weekStart(r.caughtDate)); s.entries++; per.set(r.studentId, s);
  }
  return [...per.values()].map((s) => ({ ...s, weeks: s.weeks.size })).sort((a, b) => b.weeks - a.weeks || b.entries - a.entries).slice(0, n);
}

export function calendar(recs: SlimRecord[], today: string, weeks = 12) {
  const start = addDays(weekStart(today), -7 * (weeks - 1)), m = count(recs, (r) => r.caughtDate);
  const cells = Array.from({ length: weeks * 7 }, (_, i) => { const date = addDays(start, i); return { date, entries: m.get(date) ?? 0, future: date > today }; });
  return { start, weeks, cells, max: Math.max(0, ...cells.map((c) => c.entries)) };
}

export function cumulativeWeekly(recs: SlimRecord[]) {
  const m = count(recs, (r) => weekStart(r.caughtDate)); let total = 0;
  return [...m.keys()].sort().map((w) => { total += m.get(w)!; return { week: md(w), entries: m.get(w)!, total }; });
}
export const sectionTotals = (recs: SlimRecord[]) => desc(count(recs, (r) => r.section ?? '–')).map(([section, entries]) => ({ section, entries }));

export function bandReasons(recs: SlimRecord[], topN = 5) {
  const top = desc(count(recs, reasonOf)).map(([r]) => r), reasons = top.length > topN ? [...top.slice(0, topN), 'Other'] : top;
  const band = (c: string | null) => (!c ? 'Not read' : +c <= 5 ? 'Classes 1–5' : +c <= 8 ? 'Classes 6–8' : 'Classes 9–12');
  const rows = ['Classes 1–5', 'Classes 6–8', 'Classes 9–12', 'Not read'].map((b) => {
    const row: Record<string, string | number> = { band: b, total: 0 }; reasons.forEach((r) => (row[r] = 0));
    for (const r of recs) if (band(r.class) === b) { const k = reasons.includes(reasonOf(r)) ? reasonOf(r) : 'Other'; row[k] = (row[k] as number) + 1; (row.total as number)++; }
    return row;
  }).filter((r) => r.total);
  return { reasons, rows };
}

const weekList = (today: string, weeks: number) => Array.from({ length: weeks }, (_, i) => addDays(weekStart(today), -7 * (weeks - 1 - i)));
export function weeklyReasonTrend(recs: SlimRecord[], today: string, weeks = 12, topN = 5) {
  const ws = weekList(today, weeks), inWin = inRange(recs, ws[0], today);
  const reasons = desc(count(inWin, reasonOf)).slice(0, topN).map(([r]) => r);
  return { reasons, rows: ws.map((w) => { const row: Record<string, string | number> = { week: md(w) }; reasons.forEach((r) => (row[r] = 0)); inRange(inWin, w, addDays(w, 6)).forEach((r) => { if (reasons.includes(reasonOf(r))) row[reasonOf(r)] = (row[reasonOf(r)] as number) + 1; }); return row; }) };
}
export function newVsReturning(recs: SlimRecord[], firstSeen: Map<string, string>, today: string, weeks = 12) {
  return weekList(today, weeks).map((w) => {
    const ids = new Set(inRange(recs, w, addDays(w, 6)).map((r) => r.studentId).filter((x): x is string => !!x));
    let fresh = 0; ids.forEach((id) => { const f = firstSeen.get(id); if (!f || f >= w) fresh++; });
    return { week: md(w), newStudents: fresh, returning: ids.size - fresh };
  });
}
export function quality(raw: SlimRecord[], today: string, weeks = 12) {
  return weekList(today, weeks).map((w) => { const r = inRange(raw, w, addDays(w, 6)); return { week: md(w), clean: r.filter((x) => !x.uncertain && x.duplicateStatus !== 'possible_duplicate').length, uncertain: r.filter((x) => x.uncertain).length, duplicates: r.filter((x) => x.duplicateStatus === 'possible_duplicate').length }; });
}

/** Defaulter of the Week: most entries in the week (possible duplicates ignored). Needs 2+ entries; ties on entries then distinct days share the title (max 3). */
export interface Award {
  weekStart: string; weekEnd: string; entries: number; defaulters: (Who & { entries: number; days: number })[];
  topClass: { class: string; entries: number } | null; topReason: { reason: string; entries: number } | null;
}
export function award(recs: SlimRecord[], from: string, to: string): Award {
  const r = nonDup(inRange(recs, from, to));
  const per = new Map<string, Who & { entries: number; days: Set<string> }>();
  for (const x of r) if (x.studentId) { const s = per.get(x.studentId) ?? { studentId: x.studentId, name: x.studentName ?? '', class: x.class, section: x.section, entries: 0, days: new Set<string>() }; s.entries++; s.days.add(x.caughtDate); per.set(x.studentId, s); }
  const ranked = [...per.values()].map((s) => ({ ...s, days: s.days.size })).sort((a, b) => b.entries - a.entries || b.days - a.days || a.name.localeCompare(b.name));
  const lead = ranked[0];
  const defaulters = lead && lead.entries >= 2 ? ranked.filter((s) => s.entries === lead.entries && s.days === lead.days).slice(0, 3) : [];
  const c = [...count(r.filter((x) => x.class), classOf).entries()].sort((x, y) => y[1] - x[1] || clsSort(x[0], y[0]))[0], re = desc(count(r.filter((x) => x.reason), reasonOf))[0];
  return { weekStart: from, weekEnd: to, entries: r.length, defaulters, topClass: c ? { class: c[0], entries: c[1] } : null, topReason: re ? { reason: re[0], entries: re[1] } : null };
}
export const awardHistory = (recs: SlimRecord[], currentWeekStart: string, n = 8) =>
  Array.from({ length: n }, (_, i) => { const ws = addDays(currentWeekStart, -7 * (i + 1)); return award(recs, ws, addDays(ws, 6)); });

export function highlights(recs: SlimRecord[]) {
  const days = count(recs, (r) => r.caughtDate), busiest = desc(days)[0];
  const per = new Map<string, number>(); recs.forEach((r) => r.studentId && bump(per, r.studentId));
  return { entries: recs.length, activeDays: days.size, avgPerActiveDay: days.size ? Math.round((recs.length / days.size) * 10) / 10 : 0, busiestDay: busiest ? { date: busiest[0], entries: busiest[1] } : null, repeatRate: repeatHistogram(recs).repeatRate };
}

export function weekCompare(all: SlimRecord[], today: string) {
  const cw = weekStart(today), pw = addDays(cw, -7), elapsed = dayIndex(today);
  const cur = inRange(all, cw, today), prev = inRange(all, pw, addDays(pw, 6)), prevSame = prev.filter((r) => dayIndex(r.caughtDate) <= elapsed);
  const uniq = (r: SlimRecord[]) => new Set(r.map((x) => x.studentId).filter(Boolean)).size;
  return {
    current: { from: cw, to: today }, previous: { from: pw, to: addDays(pw, 6) }, daysElapsed: elapsed + 1,
    totals: { current: cur.length, previousFull: prev.length, previousSamePoint: prevSame.length, diffSamePoint: cur.length - prevSame.length, pctSamePoint: pctChange(cur.length, prevSame.length) },
    uniqueStudents: { current: uniq(cur), previousFull: uniq(prev) },
    byWeekday: weekdayCompare(cur, prev), reasons: compareBy(cur, prev, reasonOf), classes: compareBy(cur, prev, classOf, clsSort),
  };
}

export interface InsightCtx { from: string; to: string; today: string; firstSeen: Map<string, string>; dedupe: boolean }
/** `raw` = every record from the widest window needed. Range charts use [from,to]; week charts always use today's calendar. */
export function computeInsights(raw: SlimRecord[], ctx: InsightCtx) {
  const base = ctx.dedupe ? nonDup(raw) : raw, range = inRange(base, ctx.from, ctx.to), cw = weekStart(ctx.today);
  const hist = repeatHistogram(range);
  return {
    highlights: highlights(range), reasonShare: reasonShare(range), weekday: weekdayTotals(range), heatmap: heatmap(range), histogram: hist,
    topByWeeks: topByWeeks(range), sections: sectionTotals(range), bands: bandReasons(range), cumulative: cumulativeWeekly(range),
    calendar: calendar(base, ctx.today), weeklyReasons: weeklyReasonTrend(base, ctx.today), newVsReturning: newVsReturning(base, ctx.firstSeen, ctx.today),
    quality: quality(raw, ctx.today), weekCompare: weekCompare(base, ctx.today),
    awards: { current: award(raw, cw, ctx.today), last: award(raw, addDays(cw, -7), addDays(cw, -1)), history: awardHistory(raw, cw) },
  };
}
export type Insights = ReturnType<typeof computeInsights>;
