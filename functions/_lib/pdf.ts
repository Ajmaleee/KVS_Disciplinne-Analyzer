import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import type { ReportData } from './report';
import { changeText } from './report';
import { prettyDate, prettyRange } from '../../shared/periods';
import { categoryColor } from '../../shared/colors';

const INK = rgb(0.137, 0.153, 0.169), MUTE = rgb(0.42, 0.45, 0.5), LINE = rgb(0.9, 0.886, 0.847), YELLOW = rgb(0.949, 0.718, 0.02), GREY = rgb(0.81, 0.79, 0.73), SOFT = rgb(1, 0.957, 0.8);
const hex = (h: string) => rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
/** Standard PDF fonts cover Latin text only. Other scripts (e.g. Devanagari) are replaced with "?". */
const safe = (s: string) => s.replace(/[^\x20-\x7E\u00A0-\u00FF]/g, '?');
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}...` : s);

export async function reportPdf(r: ReportData): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const W = 595, H = 842, M = 48, CW = W - 2 * M;
  let page!: PDFPage, y = 0;
  const newPage = () => { page = doc.addPage([W, H]); page.drawRectangle({ x: 0, y: H - 6, width: W, height: 6, color: YELLOW }); y = H - M; };
  const need = (h: number) => { if (y - h < M) newPage(); };
  const text = (s: string, x: number, size = 10, f: PDFFont = font, color = INK) => page.drawText(safe(s), { x, y, size, font: f, color });
  const heading = (s: string) => { need(60); y -= 22; text(s, M, 12, bold); y -= 6; page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.7, color: LINE }); y -= 14; };
  const kv = (k: string, v: string) => { need(16); text(k, M, 10, font, MUTE); text(v, M + 230, 10, bold); y -= 16; };
  const note = (s: string) => { need(14); text(s, M, 8, font, MUTE); y -= 12; };
  const bars = (rows: [string, number][], max: number, color = YELLOW) => rows.forEach(([label, n]) => {
    need(16); text(cut(label, 34), M, 9);
    const w = max ? Math.max(n ? 2 : 0, (n / max) * 230) : 0;
    page.drawRectangle({ x: M + 190, y: y - 2, width: w, height: 9, color }); text(String(n), M + 196 + w, 9, bold); y -= 15;
  });

  newPage();
  const c = r.current, i = r.insights, label = i.isWeek ? 'Week' : 'Period';
  text(r.school, M, 10, font, MUTE); y -= 26; text('Weekly School Discipline Report', M, 20, bold); y -= 20;
  text(`Reporting period: ${prettyRange(r.range)}`, M, 11); y -= 15; text(`Generated: ${prettyDate(r.generatedAt.slice(0, 10))}`, M, 9, font, MUTE); y -= 6;

  heading('Overall');
  kv('Recorded entries', String(c.entries)); kv('Unique students recorded', String(c.uniqueStudents)); kv('Unique student-days', String(c.uniqueStudentDays));
  kv('Classes represented', String(c.classesRepresented)); kv('Possible duplicate entries', String(c.possibleDuplicates)); kv('Entries flagged uncertain', String(c.uncertain));
  kv('Students recorded more than once', i.hist.repeatRate === null ? 'none recorded' : `${i.hist.repeatStudents} of ${i.hist.students} (${i.hist.repeatRate}%)`);

  if (i.showAward) {
    need(96); y -= 14;
    const top = y + 10, lines: [string, boolean][] = [[`Defaulter of the ${label}`, true]];
    if (!i.award.defaulters.length) lines.push(['Nobody was recorded more than once. A quiet one.', false]);
    for (const d of i.award.defaulters) lines.push([r.includeStudents ? `${d.name}, Class ${d.class ?? '?'}${d.section ?? ''}: ${d.entries} entries on ${d.days} day${d.days > 1 ? 's' : ''}` : `A student recorded ${d.entries} times on ${d.days} day${d.days > 1 ? 's' : ''}`, false]);
    lines.push([`Class of the ${label}: ${i.award.topClass ? `Class ${i.award.topClass.class} (${i.award.topClass.entries} entries)` : 'none'}    Reason of the ${label}: ${i.award.topReason ? `${i.award.topReason.reason} (${i.award.topReason.entries})` : 'none'}`, false]);
    const h = lines.length * 15 + 12;
    page.drawRectangle({ x: M, y: top - h, width: CW, height: h, color: SOFT, borderColor: YELLOW, borderWidth: 1 });
    y = top - 18; lines.forEach(([s, b], n) => { text(cut(s, 110), M + 12, b ? 11 : 9.5, b ? bold : font); y -= n === 0 ? 17 : 15; });
    y = top - h - 4;
  }

  heading('Comparison with the previous period');
  kv(`This period (${prettyRange(r.range)})`, String(c.entries)); kv(`Previous (${prettyRange(r.previous)})`, String(r.prev.entries)); kv('Change in recorded entries', changeText(r));
  kv('Unique students: this vs previous', `${c.uniqueStudents} vs ${r.prev.uniqueStudents}`);

  heading('Categories');
  if (!i.share.length) { text('No entries recorded in this period.', M, 10, font, MUTE); y -= 14; }
  else {
    need(40); let x = M;
    for (const s of i.share) { const w = (s.share / 100) * CW; page.drawRectangle({ x, y: y - 12, width: w, height: 14, color: hex(categoryColor(s.reason)) }); x += w; }
    y -= 30;
    need(16); text('Category', M + 14, 8, bold, MUTE); text('Now', M + 250, 8, bold, MUTE); text('Share', M + 290, 8, bold, MUTE); text('Before', M + 340, 8, bold, MUTE); text('Change', M + 395, 8, bold, MUTE); y -= 13;
    const share = new Map(i.share.map((s) => [s.reason, s.share]));
    for (const x2 of i.reasons) {
      need(15); page.drawRectangle({ x: M, y: y - 1, width: 9, height: 9, color: hex(categoryColor(x2.key)) });
      text(cut(x2.key, 38), M + 14, 9); text(String(x2.current), M + 250, 9, bold); text(`${share.get(x2.key) ?? 0}%`, M + 290, 9); text(String(x2.previous), M + 340, 9, font, MUTE);
      text(x2.diff > 0 ? `+${x2.diff}` : x2.diff < 0 ? `${x2.diff}` : '0', M + 395, 9, bold, x2.diff > 0 ? rgb(0.7, 0.15, 0.12) : x2.diff < 0 ? rgb(0.18, 0.49, 0.2) : MUTE); y -= 14;
    }
  }

  need(175); // keep the whole weekday chart on one page
  heading('By day of the week (yellow = this period, grey = previous)');
  const maxD = Math.max(1, ...i.weekday.flatMap((d) => [d.current, d.previous]));
  for (const d of i.weekday) {
    need(20); text(d.day, M, 9);
    page.drawRectangle({ x: M + 40, y: y - 1, width: Math.max(d.current ? 2 : 0, (d.current / maxD) * 300), height: 6, color: YELLOW });
    page.drawRectangle({ x: M + 40, y: y - 8, width: Math.max(d.previous ? 2 : 0, (d.previous / maxD) * 300), height: 6, color: GREY });
    text(`${d.current} / ${d.previous}`, M + 348, 8.5, font, MUTE); y -= 19;
  }

  if (c.daily.length) { heading('Entries per day'); bars(c.daily.map((d) => [prettyDate(d.date), d.entries]), Math.max(...c.daily.map((d) => d.entries))); }
  heading('Entries by class');
  if (c.byClass.length) {
    bars(c.byClass.map((x) => [x.class === 'Unknown' ? 'Class not readable' : `Class ${x.class} (${x.uniqueStudents} students)`, x.entries]), Math.max(...c.byClass.map((x) => x.entries)));
    const top = [...c.byClass].sort((a, b) => b.entries - a.entries)[0]; y -= 2; text(`Highest count: ${top.class === 'Unknown' ? 'class not readable' : `Class ${top.class}`} with ${top.entries} entries`, M, 9, font, MUTE); y -= 12;
  } else { text('No entries recorded in this period.', M, 10, font, MUTE); y -= 14; }

  if (i.heat.classes.length) {
    heading('Class by category heatmap');
    const cols = i.heat.reasons.length, cw = Math.min(58, (CW - 52) / cols);
    need(30); i.heat.reasons.forEach((rs, k) => text(cut(rs.replace(/^Improper /, ''), 12), M + 52 + k * cw, 6.5, bold, MUTE)); y -= 13;
    i.heat.classes.forEach((cl, ri) => {
      need(16); text(cl === 'Unknown' ? 'Not read' : `Class ${cl}`, M, 8.5);
      i.heat.cells[ri].forEach((n, k) => {
        const a = i.heat.max ? n / i.heat.max : 0;
        page.drawRectangle({ x: M + 52 + k * cw, y: y - 4, width: cw - 2, height: 13, color: n ? rgb(1 - 0.05 * a, 0.96 - 0.25 * a, 0.8 - 0.74 * a) : rgb(0.95, 0.94, 0.9) });
        if (n) page.drawText(String(n), { x: M + 52 + k * cw + (cw - 2) / 2 - 3, y: y - 1, size: 8, font: bold, color: INK });
      }); y -= 15;
    });
  }

  heading('How often students were recorded');
  if (i.hist.students) { bars(i.hist.buckets.map((b) => [`${b.bucket} time${b.bucket === '1' ? '' : 's'}`, b.students]), Math.max(1, ...i.hist.buckets.map((b) => b.students)), hex('#5B8A8A')); note('Number of students by how many times they were recorded in this period.'); }
  else { text('No identified students in this period.', M, 10, font, MUTE); y -= 14; }

  if (r.includeStudents) {
    heading('Students with the most recorded entries in this period');
    const rows = c.topStudents.filter((s) => s.entries > 1);
    if (!rows.length) { text('No student was recorded more than once in this period.', M, 10, font, MUTE); y -= 14; }
    for (const s of rows) { need(16); text(s.name, M, 10, bold); text(`Class ${s.class ?? '?'}${s.section ?? ''}`, M + 200, 10); text(String(s.entries), M + 280, 10, bold); text(s.topReason ?? '', M + 310, 9, font, MUTE); y -= 15; }
  }
  need(40); y -= 18;
  text('Counts include only students recorded as defaulters. They do not measure overall uniform compliance.', M, 8, font, MUTE);
  doc.getPages().forEach((p, n, a) => p.drawText(`Page ${n + 1} of ${a.length}`, { x: W - M - 50, y: 24, size: 8, font, color: MUTE }));
  return doc.save();
}
