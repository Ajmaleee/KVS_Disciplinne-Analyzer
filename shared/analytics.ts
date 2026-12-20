import { addDays, monthKey, weekStart } from './periods';

export interface SlimRecord {
  studentId: string | null; studentName: string | null; class: string | null; section: string | null;
  reason: string | null; caughtDate: string; duplicateStatus: string; uncertain: boolean;
}
export interface Stats {
  rawEntries: number; entries: number; uniqueStudents: number; uniqueStudentDays: number;
  possibleDuplicates: number; uncertain: number; classesRepresented: number; dedupe: boolean;
  byClass: { class: string; entries: number; uniqueStudents: number }[];
  byReason: { reason: string; entries: number }[];
  topStudents: { studentId: string; name: string; class: string | null; section: string | null; entries: number; topReason: string | null; lastDate: string }[];
  daily: { date: string; entries: number }[];
  weekly: { weekStart: string; entries: number }[];
  monthly: { month: string; entries: number }[];
  monthlyByClass: Record<string, Record<string, number>>;
  monthlyByReason: Record<string, Record<string, number>>;
}
const bump = (m: Map<string, number>, k: string, n = 1) => m.set(k, (m.get(k) ?? 0) + n);
const classOrder = (a: string, b: string) => (a === 'Unknown' ? 1 : b === 'Unknown' ? -1 : +a - +b);

export function computeStats(all: SlimRecord[], dedupe = false): Stats {
  const possibleDuplicates = all.filter((r) => r.duplicateStatus === 'possible_duplicate').length;
  const recs = dedupe ? all.filter((r) => r.duplicateStatus !== 'possible_duplicate') : all;

  const students = new Set<string>(), studentDays = new Set<string>();
  const cls = new Map<string, number>(), clsStudents = new Map<string, Set<string>>(), reasons = new Map<string, number>();
  const daily = new Map<string, number>(), weekly = new Map<string, number>(), monthly = new Map<string, number>();
  const mClass: Stats['monthlyByClass'] = {}, mReason: Stats['monthlyByReason'] = {};
  const perStudent = new Map<string, { name: string; class: string | null; section: string | null; n: number; reasons: Map<string, number>; last: string }>();

  for (const r of recs) {
    const c = r.class ?? 'Unknown', reason = r.reason ?? 'Not readable', mk = monthKey(r.caughtDate);
    bump(cls, c); bump(reasons, reason); bump(daily, r.caughtDate); bump(weekly, weekStart(r.caughtDate)); bump(monthly, mk);
    (mClass[mk] ??= {})[c] = (mClass[mk][c] ?? 0) + 1;
    (mReason[mk] ??= {})[reason] = (mReason[mk][reason] ?? 0) + 1;
    if (r.studentId) {
      students.add(r.studentId); studentDays.add(`${r.studentId}|${r.caughtDate}`);
      if (!clsStudents.has(c)) clsStudents.set(c, new Set());
      clsStudents.get(c)!.add(r.studentId);
      const s = perStudent.get(r.studentId) ?? { name: r.studentName ?? '', class: r.class, section: r.section, n: 0, reasons: new Map(), last: '' };
      s.n++; bump(s.reasons, reason);
      if (r.caughtDate > s.last) s.last = r.caughtDate;
      perStudent.set(r.studentId, s);
    }
  }
  const top = (m: Map<string, number>) => [...m.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  return {
    rawEntries: all.length, entries: recs.length, uniqueStudents: students.size, uniqueStudentDays: studentDays.size,
    possibleDuplicates, uncertain: recs.filter((r) => r.uncertain).length, classesRepresented: [...cls.keys()].filter((k) => k !== 'Unknown').length, dedupe,
    byClass: [...cls.keys()].sort(classOrder).map((k) => ({ class: k, entries: cls.get(k)!, uniqueStudents: clsStudents.get(k)?.size ?? 0 })),
    byReason: [...reasons.entries()].sort((a, b) => b[1] - a[1]).map(([reason, entries]) => ({ reason, entries })),
    topStudents: [...perStudent.entries()].sort((a, b) => b[1].n - a[1].n || (a[1].last < b[1].last ? 1 : -1)).slice(0, 10)
      .map(([studentId, s]) => ({ studentId, name: s.name, class: s.class, section: s.section, entries: s.n, topReason: top(s.reasons), lastDate: s.last })),
    daily: [...daily.entries()].sort().map(([date, entries]) => ({ date, entries })),
    weekly: [...weekly.entries()].sort().map(([weekStart, entries]) => ({ weekStart, entries })),
    monthly: [...monthly.entries()].sort().map(([month, entries]) => ({ month, entries })),
    monthlyByClass: mClass, monthlyByReason: mReason,
  };
}

/** Fills missing days with zero so charts show gaps honestly instead of joining across them. */
export function fillDays(daily: Stats['daily'], from: string, to: string, max = 400) {
  const m = new Map(daily.map((d) => [d.date, d.entries]));
  const out: Stats['daily'] = [];
  for (let d = from, i = 0; d <= to && i < max; d = addDays(d, 1), i++) out.push({ date: d, entries: m.get(d) ?? 0 });
  return out;
}
