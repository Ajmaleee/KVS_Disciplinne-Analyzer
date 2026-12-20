import { istNow, previousWeekRange, type Range } from './periods';
import type { Settings } from './types';

/**
 * Decides whether the scheduled report is due. The Worker is triggered every 30 minutes (UTC);
 * this checks the configured day and time in Asia/Kolkata. Once the time has passed, every later tick
 * the same day returns the period again; the send step is idempotent per period, so it only
 * sends if that week has not already been delivered (this also gives automatic retries after a failure).
 */
export function dueReport(s: Pick<Settings, 'autoReportEnabled' | 'reportWeekday' | 'reportHour' | 'reportMinute'>, now = new Date()): Range | null {
  if (!s.autoReportEnabled) return null;
  const t = istNow(now);
  if (t.weekday !== s.reportWeekday) return null;
  if (t.hour * 60 + t.minute < s.reportHour * 60 + s.reportMinute) return null;
  return previousWeekRange(t.date);
}
