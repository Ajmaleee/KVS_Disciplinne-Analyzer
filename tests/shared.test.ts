import { describe, expect, it } from 'vitest';
import { addDays, istNow, monthStart, pctChange, presetRange, previousMonthRange, previousWeekRange, priorRange, weekStart, isDate } from '../shared/periods';
import { canonicalReason, isUncertain, makeStudentId, normaliseClass, parseExtraction } from '../shared/validate';
import { computeStats, fillDays, type SlimRecord } from '../shared/analytics';

describe('periods (IST)', () => {
  it('converts UTC to IST across midnight', () => {
    expect(istNow(new Date('2026-12-14T19:00:00Z'))).toMatchObject({ date: '2026-12-15', hour: 0, minute: 30, weekday: 2 });
  });
  it('Monday 7:30 IST is Sunday 02:00 UTC', () => {
    expect(istNow(new Date('2026-12-21T02:00:00Z'))).toMatchObject({ date: '2026-12-21', weekday: 1, hour: 7, minute: 30 });
  });
  it('finds Monday as week start', () => {
    expect(weekStart('2026-12-18')).toBe('2026-12-14'); // Friday
    expect(weekStart('2026-12-20')).toBe('2026-12-14'); // Sunday
    expect(weekStart('2026-12-14')).toBe('2026-12-14');
  });
  it('previous report week is the prior Monday-Sunday', () => {
    expect(previousWeekRange('2026-12-21')).toEqual({ from: '2026-12-14', to: '2026-12-20' });
    expect(previousWeekRange('2026-12-18')).toEqual({ from: '2026-12-07', to: '2026-12-13' });
  });
  it('previous month handles year boundary and month length', () => {
    expect(previousMonthRange('2027-01-10')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(previousMonthRange('2026-03-05')).toEqual({ from: '2026-02-01', to: '2026-02-28' });
    expect(previousMonthRange('2028-03-05')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
  });
  it('prior range has equal length', () => {
    expect(priorRange({ from: '2026-12-14', to: '2026-12-20' })).toEqual({ from: '2026-12-07', to: '2026-12-13' });
  });
  it('presets', () => {
    expect(presetRange('month', '2026-12-18')).toEqual({ from: '2026-12-01', to: '2026-12-18' });
    expect(presetRange('year', '2026-12-18').from).toBe('2026-01-01');
    expect(monthStart('2026-12-18')).toBe('2026-12-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
  it('percent change is null when previous is zero', () => {
    expect(pctChange(5, 0)).toBeNull();
    expect(pctChange(15, 20)).toBe(-25);
  });
  it('validates dates', () => { expect(isDate('2026-02-30')).toBe(false); expect(isDate('2026-02-28')).toBe(true); });
});

describe('class parsing', () => {
  it.each([['10', null, '10', null], ['10th', null, '10', null], ['Class X', null, '10', null], ['9-B', null, '9', 'B'], ['IX B', null, '9', 'B'],
    ['10A', null, '10', 'A'], ['6', 'c', '6', 'C'], ['13', null, null, null], ['0', null, null, null], ['abc', null, null, null], [null, 'a', null, 'A']])(
    '%s / %s', (c, s, ec, es) => { expect(normaliseClass(c, s)).toEqual({ class: ec, section: es }); });
});

describe('extraction validation', () => {
  it('normalises and flags uncertain rows', () => {
    const { records } = parseExtraction(JSON.stringify({ records: [
      { studentName: ' Aarav  Sharma ', class: '8', section: 'a', reason: 'improper footwear', originalReason: 'shoes', confidence: 0.95 },
      { studentName: null, class: '7', section: null, reason: 'No ID card', originalReason: 'no id', confidence: 0.9 },
      { studentName: 'Meera', class: '5', section: 'B', reason: 'Incomplete uniform', originalReason: 'x', confidence: 0.4 },
    ] }));
    expect(records[0]).toMatchObject({ studentName: 'Aarav Sharma', class: '8', section: 'A' });
    expect(records.map(isUncertain)).toEqual([false, true, true]);
  });
  it('rejects invalid output', () => {
    expect(() => parseExtraction('not json')).toThrow();
    expect(() => parseExtraction('{"x":1}')).toThrow();
  });
  it('strips code fences and counts rejects', () => {
    const r = parseExtraction('```json\n{"records":[1,{"studentName":"A B","class":"3","confidence":2}]}\n```');
    expect(r.rejected).toBe(1);
    expect(r.records[0].confidence).toBe(1);
  });
  it('reuses existing reason categories case-insensitively', () => {
    expect(canonicalReason('missing id card', ['Missing ID card'])).toBe('Missing ID card');
    expect(canonicalReason('late tie', [])).toBe('Late tie');
    expect(canonicalReason(null, [])).toBeNull();
  });
  it('student ids ignore case and punctuation but not class', async () => {
    expect(await makeStudentId('Rahul K.', '8', 'A')).toBe(await makeStudentId('rahul  k', '8', 'A'));
    expect(await makeStudentId('Rahul K', '8', 'A')).not.toBe(await makeStudentId('Rahul K', '9', 'A'));
  });
});

const rec = (id: string | null, name: string, cls: string | null, reason: string, date: string, dup = false): SlimRecord =>
  ({ studentId: id, studentName: name, class: cls, section: 'A', reason, caughtDate: date, duplicateStatus: dup ? 'possible_duplicate' : 'none', uncertain: false });

describe('computeStats', () => {
  const data = [
    rec('a', 'Asha Test', '8', 'Missing ID card', '2026-12-14'), rec('a', 'Asha Test', '8', 'Missing ID card', '2026-12-14', true),
    rec('a', 'Asha Test', '8', 'Improper footwear', '2026-12-16'), rec('b', 'Bhanu Test', '10', 'Improper footwear', '2026-12-16'),
    rec(null, '', null, 'Late tie', '2026-12-17'),
  ];
  it('separates raw entries, unique students and student-days', () => {
    const s = computeStats(data);
    expect(s).toMatchObject({ rawEntries: 5, entries: 5, uniqueStudents: 2, uniqueStudentDays: 3, possibleDuplicates: 1, classesRepresented: 2 });
    expect(s.byClass.map((c) => c.class)).toEqual(['8', '10', 'Unknown']);
    expect(s.topStudents[0]).toMatchObject({ studentId: 'a', entries: 3 });
    expect(s.byReason.map((r) => r.entries)).toEqual([2, 2, 1]);
    expect(s.byReason.reduce((n, r) => n + r.entries, 0)).toBe(5);
  });
  it('duplicate-adjusted view excludes flagged repeats only', () => {
    const s = computeStats(data, true);
    expect(s).toMatchObject({ rawEntries: 5, entries: 4, possibleDuplicates: 1, dedupe: true });
  });
  it('groups weekly and monthly', () => {
    const s = computeStats(data);
    expect(s.weekly).toEqual([{ weekStart: '2026-12-14', entries: 5 }]);
    expect(s.monthly).toEqual([{ month: '2026-12', entries: 5 }]);
  });
  it('handles empty input honestly', () => {
    expect(computeStats([])).toMatchObject({ entries: 0, uniqueStudents: 0, topStudents: [], byClass: [] });
  });
  it('fills zero days', () => {
    expect(fillDays([{ date: '2026-12-15', entries: 2 }], '2026-12-14', '2026-12-16').map((d) => d.entries)).toEqual([0, 2, 0]);
  });
});

import { dueReport } from '../shared/schedule';
describe('weekly schedule', () => {
  const s = { autoReportEnabled: true, reportWeekday: 1, reportHour: 7, reportMinute: 30 };
  it('is not due before 07:30 IST Monday', () => { expect(dueReport(s, new Date('2026-12-21T01:59:00Z'))).toBeNull(); });
  it('is due from 07:30 IST Monday and targets the previous week', () => {
    expect(dueReport(s, new Date('2026-12-21T02:00:00Z'))).toEqual({ from: '2026-12-14', to: '2026-12-20' });
    expect(dueReport(s, new Date('2026-12-21T10:00:00Z'))).toEqual({ from: '2026-12-14', to: '2026-12-20' });
  });
  it('is not due on other days or when disabled', () => {
    expect(dueReport(s, new Date('2026-12-22T05:00:00Z'))).toBeNull();
    expect(dueReport({ ...s, autoReportEnabled: false }, new Date('2026-12-21T05:00:00Z'))).toBeNull();
  });
  it('uses IST, not UTC, for the weekday (Sunday 20:00 UTC is Monday 01:30 IST)', () => {
    expect(dueReport({ ...s, reportHour: 1, reportMinute: 0 }, new Date('2026-12-20T20:00:00Z'))).toEqual({ from: '2026-12-14', to: '2026-12-20' });
  });
});

import { matchSeed, resolveCategory, SEED_CATEGORIES } from '../shared/categories';
describe('categories by meaning', () => {
  it.each([
    ['shoes not proper', 'Improper footwear'], ['wearing sandals', 'Improper footwear'], ['Sports shoe', 'Improper footwear'], ['slippers', 'Improper footwear'],
    ['no id', 'Missing ID card'], ['ID card missing', 'Missing ID card'], ['identity card not worn', 'Missing ID card'], ['I-card', 'Missing ID card'],
    ['untidy hair', 'Improper hair'], ['hair gel', 'Improper hair'], ['long hairs', 'Improper hair'], ['hair too long', 'Improper hair'],
    ['bad haircut', 'Improper haircut'], ['hair style', 'Improper haircut'], ['hair not cut', 'Improper haircut'], ['stylish hair cut', 'Improper haircut'],
  ])('%s -> %s', (text, cat) => { expect(matchSeed(text)).toBe(cat); });
  it('does not force unrelated reasons into a standard category', () => {
    for (const t of ['nails not cut', 'no belt', 'untidy tie', 'dirty uniform', 'coloured socks', 'card game']) expect(matchSeed(t)).toBeNull();
  });
  it('maps by the original handwriting even when the AI label is vague', () => {
    expect(resolveCategory('Uniform issue', 'shoes', SEED_CATEGORIES)).toEqual({ category: 'Improper footwear', isNew: false });
  });
  it('creates a new category once, then reuses it (case, spacing and plurals ignored)', () => {
    const known = [...SEED_CATEGORIES];
    const first = resolveCategory('untrimmed nails', 'nails not cut', known);
    expect(first).toEqual({ category: 'Untrimmed nails', isNew: true });
    known.push(first.category!);
    expect(resolveCategory('Untrimmed Nail', null, known)).toEqual({ category: 'Untrimmed nails', isNew: false });
    expect(resolveCategory('UNTRIMMED  NAILS', 'x', known).isNew).toBe(false);
  });
  it('handles empty input', () => { expect(resolveCategory(null, null, SEED_CATEGORIES)).toEqual({ category: null, isNew: false }); });
});

import { award, awardHistory, bandReasons, calendar, compareBy, computeInsights, heatmap, repeatHistogram, topByWeeks, weekCompare, weekdayCompare, reasonShare, dayIndex } from '../shared/insights';
const R = (id: string | null, name: string, cls: string | null, reason: string, date: string, over: Partial<SlimRecord> = {}): SlimRecord =>
  ({ studentId: id, studentName: name, class: cls, section: 'A', reason, caughtDate: date, duplicateStatus: 'none', uncertain: false, ...over });

describe('insights', () => {
  // Week of Mon 2026-12-14. Asha caught 3x on 3 days, Bhanu 3x on 2 days, Chitra 1x.
  const wk = [R('a', 'Asha', '8', 'Improper footwear', '2026-12-14'), R('a', 'Asha', '8', 'Missing ID card', '2026-12-15'), R('a', 'Asha', '8', 'Improper footwear', '2026-12-16'),
    R('b', 'Bhanu', '10', 'Improper hair', '2026-12-14'), R('b', 'Bhanu', '10', 'Improper haircut', '2026-12-14'), R('b', 'Bhanu', '10', 'Improper hair', '2026-12-15'), R('c', 'Chitra', '6', 'Missing ID card', '2026-12-16')];
  it('Defaulter of the Week: most entries, tie broken by distinct days', () => {
    const a = award(wk, '2026-12-14', '2026-12-20');
    expect(a.defaulters.map((d) => d.name)).toEqual(['Asha']); expect(a.defaulters[0]).toMatchObject({ entries: 3, days: 3 });
    expect(a.topClass).toEqual({ class: '8', entries: 3 }); expect(a.entries).toBe(7);
  });
  it('shares the title on a full tie and ignores possible duplicates', () => {
    const t = [R('a', 'Asha', '8', 'x', '2026-12-14'), R('a', 'Asha', '8', 'x', '2026-12-15'), R('b', 'Bhanu', '9', 'x', '2026-12-14'), R('b', 'Bhanu', '9', 'x', '2026-12-15'), R('b', 'Bhanu', '9', 'x', '2026-12-15', { duplicateStatus: 'possible_duplicate' })];
    expect(award(t, '2026-12-14', '2026-12-20').defaulters.map((d) => d.name).sort()).toEqual(['Asha', 'Bhanu']);
  });
  it('gives no title when nobody was caught twice', () => {
    expect(award([R('a', 'A', '8', 'x', '2026-12-14'), R('b', 'B', '8', 'x', '2026-12-15')], '2026-12-14', '2026-12-20').defaulters).toEqual([]);
    expect(award([], '2026-12-14', '2026-12-20')).toMatchObject({ entries: 0, defaulters: [], topClass: null });
  });
  it('award history covers previous weeks only', () => {
    const h = awardHistory(wk, '2026-12-21', 2); expect(h[0].weekStart).toBe('2026-12-14'); expect(h[0].defaulters[0].name).toBe('Asha'); expect(h[1].weekStart).toBe('2026-12-07');
  });
  it('compares this week with the same point last week, not the full previous week', () => {
    const prev = [R('a', 'A', '8', 'Improper hair', '2026-12-07'), R('a', 'A', '8', 'Improper hair', '2026-12-08'), R('a', 'A', '8', 'Improper hair', '2026-12-11')];
    const w = weekCompare([...wk, ...prev], '2026-12-16'); // Wednesday
    expect(w.totals).toMatchObject({ current: 7, previousFull: 3, previousSamePoint: 2, diffSamePoint: 5 }); expect(w.daysElapsed).toBe(3);
    expect(w.byWeekday[0]).toEqual({ day: 'Mon', current: 3, previous: 1 });
  });
  it('week comparison is honest when last week was empty', () => { expect(weekCompare(wk, '2026-12-16').totals.pctSamePoint).toBeNull(); });
  it('reason share sums to ~100 and sorts by count', () => {
    const s = reasonShare(wk); expect(s[0].entries).toBeGreaterThanOrEqual(s[1].entries); expect(Math.round(s.reduce((n, x) => n + x.share, 0))).toBe(100);
  });
  it('heatmap groups the long tail into Other', () => {
    const many = Array.from({ length: 10 }, (_, i) => R('s' + i, 'S' + i, '8', 'Reason ' + i, '2026-12-14'));
    const h = heatmap(many, 4); expect(h.reasons).toHaveLength(4); expect(h.reasons[3]).toBe('Other'); expect(h.cells[0].reduce((a, b) => a + b, 0)).toBe(10);
  });
  it('repeat histogram and rate', () => {
    const h = repeatHistogram(wk); expect(h.buckets.map((b) => b.students)).toEqual([1, 0, 2, 0, 0]); expect(h.repeatRate).toBe(66.7);
  });
  it('top by distinct weeks', () => {
    const t = topByWeeks([R('a', 'A', '8', 'x', '2026-12-01'), R('a', 'A', '8', 'x', '2026-12-08'), R('a', 'A', '8', 'x', '2026-12-09'), R('b', 'B', '8', 'x', '2026-12-08'), R('b', 'B', '8', 'x', '2026-12-09'), R('b', 'B', '8', 'x', '2026-12-10')]);
    expect(t[0]).toMatchObject({ studentId: 'a', weeks: 2, entries: 3 });
  });
  it('calendar is Monday-aligned, 12 weeks, marks future days', () => {
    const c = calendar(wk, '2026-12-16'); expect(c.cells).toHaveLength(84); expect(dayIndex(c.cells[0].date)).toBe(0); expect(c.cells.find((x) => x.date === '2026-12-17')!.future).toBe(true);
    expect(c.cells.find((x) => x.date === '2026-12-14')!.entries).toBe(3);
  });
  it('class bands and compareBy', () => {
    expect(bandReasons(wk).rows.map((r) => r.band)).toEqual(['Classes 6–8', 'Classes 9–12']);
    expect(compareBy(wk, [], (r) => r.class ?? '', (a, b) => +a - +b).map((c) => c.key)).toEqual(['6', '8', '10']);
    expect(weekdayCompare(wk, [])[0].current).toBe(3);
  });
  it('computeInsights composes everything and honours the duplicate toggle', () => {
    const raw = [...wk, R('a', 'Asha', '8', 'Improper footwear', '2026-12-14', { duplicateStatus: 'possible_duplicate', uncertain: true })];
    const first = new Map([['a', '2026-12-14'], ['b', '2026-11-01']]);
    const i = computeInsights(raw, { from: '2026-12-01', to: '2026-12-20', today: '2026-12-16', firstSeen: first, dedupe: false });
    const d = computeInsights(raw, { from: '2026-12-01', to: '2026-12-20', today: '2026-12-16', firstSeen: first, dedupe: true });
    expect(i.highlights.entries).toBe(8); expect(d.highlights.entries).toBe(7);
    expect(i.awards.current.defaulters[0].name).toBe('Asha'); expect(i.awards.current.defaulters[0].entries).toBe(3); // duplicate ignored for the award
    expect(i.newVsReturning.at(-1)).toMatchObject({ newStudents: 2, returning: 1 }); // a,c are new this week; b first seen in Nov
    expect(i.quality.at(-1)).toMatchObject({ uncertain: 1, duplicates: 1 });
    expect(i.calendar.cells).toHaveLength(84);
  });
});
