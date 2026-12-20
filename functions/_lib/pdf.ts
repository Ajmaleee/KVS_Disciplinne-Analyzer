import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import type { ReportData } from './report';
import { changeText } from './report';
import { prettyDate, prettyRange } from '../../shared/periods';

const INK = rgb(0.137, 0.153, 0.169), MUTE = rgb(0.42, 0.45, 0.5), LINE = rgb(0.9, 0.886, 0.847), YELLOW = rgb(0.949, 0.718, 0.02);
/** Standard PDF fonts cover Latin text only. Other scripts (e.g. Devanagari) are replaced with "?". */
const safe = (s: string) => s.replace(/[^\x20-\x7E\u00A0-\u00FF]/g, '?');

export async function reportPdf(r: ReportData): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const W = 595, H = 842, M = 48;
  let page: PDFPage, y = 0;
  const newPage = () => { page = doc.addPage([W, H]); page.drawRectangle({ x: 0, y: H - 6, width: W, height: 6, color: YELLOW }); y = H - M; };
  const need = (h: number) => { if (y - h < M) newPage(); };
  const text = (s: string, x: number, size = 10, f: PDFFont = font, color = INK) => page.drawText(safe(s), { x, y, size, font: f, color });
  const heading = (s: string) => { need(40); y -= 22; text(s, M, 12, bold); y -= 6; page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.7, color: LINE }); y -= 14; };
  const kv = (k: string, v: string) => { need(16); text(k, M, 10, font, MUTE); text(v, M + 230, 10, bold); y -= 16; };
  const bars = (rows: [string, number][], max: number) => rows.forEach(([label, n]) => {
    need(16); text(label.length > 34 ? `${label.slice(0, 33)}...` : label, M, 9); 
    const w = max ? Math.max(2, (n / max) * 230) : 0;
    page.drawRectangle({ x: M + 190, y: y - 2, width: w, height: 9, color: YELLOW }); text(String(n), M + 196 + w, 9, bold); y -= 15;
  });

  newPage();
  text(r.school, M, 10, font, MUTE); y -= 26; text('Weekly School Discipline Report', M, 20, bold); y -= 20;
  text(`Reporting period: ${prettyRange(r.range)}`, M, 11); y -= 15; text(`Generated: ${prettyDate(r.generatedAt.slice(0, 10))}`, M, 9, font, MUTE); y -= 6;

  const c = r.current;
  heading('Overall');
  kv('Recorded entries', String(c.entries)); kv('Unique students recorded', String(c.uniqueStudents)); kv('Unique student-days', String(c.uniqueStudentDays));
  kv('Classes represented', String(c.classesRepresented)); kv('Possible duplicate entries', String(c.possibleDuplicates)); kv('Entries flagged uncertain', String(c.uncertain));

  heading('Comparison with the previous period');
  kv(`This period (${prettyRange(r.range)})`, String(c.entries)); kv(`Previous (${prettyRange(r.previous)})`, String(r.prev.entries)); kv('Change in recorded entries', changeText(r));
  kv('Unique students: this vs previous', `${c.uniqueStudents} vs ${r.prev.uniqueStudents}`);
  kv('Most common reason: this vs previous', `${c.byReason[0]?.reason ?? 'none'} vs ${r.prev.byReason[0]?.reason ?? 'none'}`);

  if (c.daily.length) { heading('Entries per day'); bars(c.daily.map((d) => [prettyDate(d.date), d.entries]), Math.max(...c.daily.map((d) => d.entries))); }
  heading('Entries by class');
  if (c.byClass.length) { bars(c.byClass.map((x) => [x.class === 'Unknown' ? 'Class not readable' : `Class ${x.class} (${x.uniqueStudents} students)`, x.entries]), Math.max(...c.byClass.map((x) => x.entries))); const top = [...c.byClass].sort((a, b) => b.entries - a.entries)[0]; y -= 2; text(`Highest count: ${top.class === 'Unknown' ? 'class not readable' : `Class ${top.class}`} with ${top.entries} entries`, M, 9, font, MUTE); y -= 12; }
  else { text('No entries recorded in this period.', M, 10, font, MUTE); y -= 14; }
  heading('Entries by reason');
  if (c.byReason.length) bars(c.byReason.slice(0, 12).map((x) => [x.reason, x.entries]), c.byReason[0].entries); else { text('No entries recorded in this period.', M, 10, font, MUTE); y -= 14; }

  if (r.includeStudents) {
    heading('Students with the most recorded entries in this period');
    const rows = c.topStudents.filter((s) => s.entries > 1);
    if (!rows.length) { text('No student was recorded more than once in this period.', M, 10, font, MUTE); y -= 14; }
    for (const s of rows) { need(16); text(s.name, M, 10, bold); text(`Class ${s.class ?? '?'}${s.section ?? ''}`, M + 200, 10); text(String(s.entries), M + 280, 10, bold); text(s.topReason ?? '', M + 310, 9, font, MUTE); y -= 15; }
  }
  need(40); y -= 18;
  page!.drawText(safe('Counts include only students recorded as defaulters. They do not measure overall uniform compliance.'), { x: M, y, size: 8, font, color: MUTE });
  doc.getPages().forEach((p, i, a) => p.drawText(`Page ${i + 1} of ${a.length}`, { x: W - M - 50, y: 24, size: 8, font, color: MUTE }));
  return doc.save();
}
