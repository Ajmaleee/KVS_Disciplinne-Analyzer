/** All dates are YYYY-MM-DD strings in the school timezone (Asia/Kolkata, UTC+5:30, no DST). */
const DAY = 86_400_000;
const IST_OFFSET = 19_800_000;
const toMs = (d: string) => Date.parse(`${d}T00:00:00Z`);
const fmt = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && fmt(toMs(s)) === s;
export const addDays = (d: string, n: number) => fmt(toMs(d) + n * DAY);

export function istNow(now = new Date()) {
  const t = new Date(now.getTime() + IST_OFFSET);
  return { date: t.toISOString().slice(0, 10), weekday: ((t.getUTCDay() + 6) % 7) + 1, hour: t.getUTCHours(), minute: t.getUTCMinutes() }; // weekday: Mon=1..Sun=7
}
export const todayIST = (now = new Date()) => istNow(now).date;
export const weekStart = (d: string) => addDays(d, -((new Date(toMs(d)).getUTCDay() + 6) % 7));
export const monthStart = (d: string) => `${d.slice(0, 8)}01`;
export const monthKey = (d: string) => d.slice(0, 7);

export interface Range { from: string; to: string }
export type Preset = 'today' | 'week' | 'month' | 'year' | 'all' | 'custom';
export const ALL_TIME_START = '2000-01-01';

export function presetRange(p: Exclude<Preset, 'custom'>, today: string): Range {
  switch (p) {
    case 'today': return { from: today, to: today };
    case 'week': return { from: weekStart(today), to: today };
    case 'month': return { from: monthStart(today), to: today };
    case 'year': return { from: `${today.slice(0, 4)}-01-01`, to: today };
    case 'all': return { from: ALL_TIME_START, to: today };
  }
}
/** The full Monday-Sunday week before the week containing `today`. */
export function previousWeekRange(today: string): Range {
  const ws = weekStart(today);
  return { from: addDays(ws, -7), to: addDays(ws, -1) };
}
export function previousMonthRange(today: string): Range {
  const end = addDays(monthStart(today), -1);
  return { from: monthStart(end), to: end };
}
/** Same-length range immediately before `r`. */
export function priorRange(r: Range): Range {
  const len = Math.round((toMs(r.to) - toMs(r.from)) / DAY) + 1;
  return { from: addDays(r.from, -len), to: addDays(r.from, -1) };
}
export function pctChange(current: number, previous: number): number | null {
  return previous === 0 ? null : Math.round(((current - previous) / previous) * 1000) / 10;
}
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function prettyDate(d: string): string {
  const [y, m, day] = d.split('-').map(Number);
  return `${day} ${MONTHS[m - 1]} ${y}`;
}
export const prettyRange = (r: Range) => (r.from === r.to ? prettyDate(r.from) : `${prettyDate(r.from)} to ${prettyDate(r.to)}`);
