import { describe, expect, it } from 'vitest';
import { computeStats } from '../shared/analytics';
import { buildPrompt } from '../functions/_lib/gemini';
import { emailHtml, subject, changeText, reportInsights, type ReportData } from '../functions/_lib/report';
import { reportPdf } from '../functions/_lib/pdf';
import { toCsv, toXlsx, type ExportRow } from '../functions/_lib/export';
import { validateSettings } from '../functions/_lib/settings';
import { toFields, fromFields } from '../functions/_lib/firestore';
import { unzipSync, strFromU8 } from 'fflate';

const r = (n: string, c: string, reason: string, d: string) => ({ studentId: n, studentName: n, class: c, section: 'A', reason, caughtDate: d, duplicateStatus: 'none', uncertain: false });
const cur = computeStats([r('a1', '8', 'Missing ID card', '2026-12-14'), r('a1', '8', 'Improper footwear', '2026-12-15'), r('b2', '10', 'Missing ID card', '2026-12-16')]);
const curRecs = [r('a1', '8', 'Missing ID card', '2026-12-14'), r('a1', '8', 'Improper footwear', '2026-12-15'), r('b2', '10', 'Missing ID card', '2026-12-16')];
const report: ReportData = { school: 'KV Test <School>', range: { from: '2026-12-14', to: '2026-12-20' }, previous: { from: '2026-12-07', to: '2026-12-13' }, generatedAt: '2026-12-21T02:00:00Z',
  current: cur, prev: computeStats([]), diff: 3, pct: null, includeStudents: true, insights: reportInsights(curRecs, [], { from: '2026-12-14', to: '2026-12-20' }, true) };

describe('reports', () => {
  it('subject matches the required format', () => {
    expect(subject(report)).toBe('Weekly School Discipline Report | KV Test <School> | 14 Dec 2026 - 20 Dec 2026');
    expect(subject(report, true).startsWith('[TEST]')).toBe(true);
  });
  it('never shows a percentage when the previous period is empty', () => { expect(changeText(report)).toContain('no percentage'); });
  it('email escapes the school name and contains no student names', () => {
    const h = emailHtml(report, true);
    expect(h).toContain('KV Test &lt;School&gt;');
    expect(h).not.toContain('a1');
    expect(h).toContain('Class 8');
  });
  it('email carries categories, comparison, awards and bars but no student names', () => {
    const h = emailHtml(report, true);
    expect(h).toContain('Missing ID card'); expect(h).toContain('Defaulter of the Week'); expect(h).toContain('a student recorded <b>2 times</b>');
    expect(h).toContain('Class of the Week'); expect(h).toContain('bgcolor="#A4533B"'); expect(h).not.toContain('a1'); expect(h).not.toContain('Asha');
  });
  it('zero values draw no bar (a 0% table cell would otherwise render full width)', () => {
    const h = emailHtml(report, true); expect(h).not.toMatch(/width="0%"/);
  });
  it('awards can be switched off', () => {
    const off = { ...report, insights: { ...report.insights, showAward: false } };
    expect(emailHtml(off, true)).not.toContain('Defaulter of the');
  });
  it('produces a valid PDF', async () => {
    const bytes = await reportPdf(report);
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-');
    expect(bytes.length).toBeGreaterThan(1500);
  });
  it('PDF survives non-Latin names', async () => { await expect(reportPdf({ ...report, current: computeStats([r('x', '5', 'Late tie', '2026-12-14')].map((x) => ({ ...x, studentName: 'राहुल' }))) })).resolves.toBeTruthy(); });
});

describe('exports', () => {
  const rows: ExportRow[] = [{ caughtDate: '2026-12-14', studentName: '=cmd|x', class: '8', section: 'A', reason: 'Say "hi"', originalReason: null, confidence: 0.9, duplicateStatus: 'none', uncertain: false }];
  it('csv quotes and neutralises formulas', () => {
    const c = toCsv(rows);
    expect(c).toContain('"\'=cmd|x"');
    expect(c).toContain('"Say ""hi"""');
  });
  it('xlsx is a zip with the four sheets', () => {
    const files = unzipSync(toXlsx(rows, report));
    expect(Object.keys(files)).toEqual(expect.arrayContaining(['xl/workbook.xml', 'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet4.xml']));
    expect(strFromU8(files['xl/workbook.xml'])).toContain('By class');
  });
});

describe('misc', () => {
  it('prompt includes existing reason labels', () => { expect(buildPrompt(['Missing ID card'])).toContain('Missing ID card'); });
  it('settings validation', () => {
    expect(validateSettings({ principalEmail: 'bad' }).error).toBeTruthy();
    expect(validateSettings({ reportHour: 25 }).error).toBeTruthy();
    expect(validateSettings({ principalEmail: 'p@school.in' }).ok?.timezone).toBe('Asia/Kolkata');
  });
  it('firestore field conversion round-trips', () => {
    const d = { a: 'x', b: 3, c: 0.5, d: true, e: null };
    expect(fromFields(toFields(d) as never)).toEqual(d);
  });
});
