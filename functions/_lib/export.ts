import { zipSync, strToU8 } from 'fflate';
import type { ReportData } from './report';

export interface ExportRow { caughtDate: string; studentName: string | null; class: string | null; section: string | null; reason: string | null; originalReason: string | null; confidence: number | null; duplicateStatus: string; uncertain: boolean }
const HEAD = ['Date', 'Student', 'Class', 'Section', 'Reason', 'Original reason', 'Confidence', 'Possible duplicate', 'Uncertain'];
const cells = (r: ExportRow): (string | number)[] => [r.caughtDate, r.studentName ?? '', r.class ?? '', r.section ?? '', r.reason ?? '', r.originalReason ?? '', r.confidence ?? '', r.duplicateStatus === 'possible_duplicate' ? 'Yes' : 'No', r.uncertain ? 'Yes' : 'No'];
/** Neutralises spreadsheet formula injection from AI-read text. */
const safeCell = (v: string | number) => (typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v);

export function toCsv(rows: ExportRow[]): string {
  const q = (v: string | number) => `"${String(safeCell(v)).replace(/"/g, '""')}"`;
  return '\uFEFF' + [HEAD, ...rows.map(cells)].map((r) => r.map(q).join(',')).join('\r\n') + '\r\n';
}

const xml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
const col = (i: number) => String.fromCharCode(65 + i);
function sheet(rows: (string | number)[][]): string {
  const body = rows.map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => { const ref = `${col(ci)}${ri + 1}`; const s = safeCell(v);
    return typeof s === 'number' ? `<c r="${ref}"><v>${s}</v></c>` : `<c r="${ref}" t="inlineStr"><is><t>${xml(s)}</t></is></c>`; }).join('')}</row>`).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${body}</sheetData></worksheet>`;
}
export function toXlsx(rows: ExportRow[], r: ReportData): Uint8Array {
  const c = r.current;
  const sheets: [string, (string | number)[][]][] = [
    ['Records', [HEAD, ...rows.map(cells)]],
    ['Summary', [['Period', `${r.range.from} to ${r.range.to}`], ['Recorded entries', c.entries], ['Unique students', c.uniqueStudents], ['Unique student-days', c.uniqueStudentDays], ['Possible duplicates', c.possibleDuplicates]]],
    ['By class', [['Class', 'Entries', 'Unique students'], ...c.byClass.map((x) => [x.class, x.entries, x.uniqueStudents])]],
    ['By reason', [['Reason', 'Entries'], ...c.byReason.map((x) => [x.reason, x.entries])]],
  ];
  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(`<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`),
    '_rels/.rels': strToU8('<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
    'xl/workbook.xml': strToU8(`<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map(([n], i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`),
    'xl/_rels/workbook.xml.rels': strToU8(`<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}</Relationships>`),
  };
  sheets.forEach(([, data], i) => { files[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(sheet(data)); });
  return zipSync(files);
}
