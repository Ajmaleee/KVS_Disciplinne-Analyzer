import type { Env } from './env';
import { getDoc, setDoc, type Plain } from './firestore';
import { DEFAULT_SETTINGS, type Settings } from '../../shared/types';

export async function loadSettings(env: Env): Promise<Settings> {
  const d = (await getDoc(env, 'appSettings/main')) ?? {};
  const s = { ...DEFAULT_SETTINGS, ...(d as Partial<Settings>) };
  if (!s.principalEmail && env.PRINCIPAL_EMAIL) s.principalEmail = env.PRINCIPAL_EMAIL;
  return s;
}
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export function validateSettings(b: Partial<Settings>): { ok: Settings; error?: undefined } | { error: string; ok?: undefined } {
  const s = { ...DEFAULT_SETTINGS, ...b };
  if (!s.schoolName.trim() || s.schoolName.length > 100) return { error: 'Enter a school name up to 100 characters.' };
  if (s.principalEmail && !EMAIL.test(s.principalEmail)) return { error: 'Enter a valid Principal email address.' };
  if (!Number.isInteger(s.reportWeekday) || s.reportWeekday < 1 || s.reportWeekday > 7) return { error: 'Choose a valid reporting day.' };
  if (!Number.isInteger(s.reportHour) || s.reportHour < 0 || s.reportHour > 23 || !Number.isInteger(s.reportMinute) || s.reportMinute < 0 || s.reportMinute > 59) return { error: 'Choose a valid reporting time.' };
  s.timezone = 'Asia/Kolkata'; // scheduling is IST-only by design
  return { ok: s };
}
export const saveSettings = (env: Env, s: Settings) => setDoc(env, 'appSettings/main', s as unknown as Plain);
