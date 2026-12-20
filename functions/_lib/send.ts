import type { Env } from './env';
import { commit, getDoc, wUpsert, audit } from './firestore';
import { loadSettings } from './settings';
import { buildReport, emailHtml, subject } from './report';
import { reportPdf } from './pdf';
import type { Range } from '../../shared/periods';

export interface SendResult { status: 'sent' | 'failed' | 'skipped'; logId: string; messageId?: string; error?: string }

const toB64 = (u: Uint8Array) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };

/**
 * Single code path for scheduled sends, manual sends and test emails.
 * Scheduled sends use a log id derived from the reporting period, so the same week is never sent twice.
 */
export async function sendReport(env: Env, range: Range, kind: 'scheduled' | 'manual' | 'test'): Promise<SendResult> {
  const logId = kind === 'scheduled' ? `weekly-${range.from}` : `${kind}-${Date.now()}`;
  const path = `reportLog/${logId}`;
  const prior = kind === 'scheduled' ? await getDoc(env, path) : null;
  if (prior?.status === 'sent') return { status: 'skipped', logId };
  const attempts = ((prior?.attempts as number) ?? 0) + 1;
  const settings = await loadSettings(env);
  const recipient = settings.principalEmail;
  const base = { id: logId, kind, from: range.from, to: range.to, recipient, generatedAt: new Date().toISOString(), attempts };
  const fail = async (error: string): Promise<SendResult> => {
    await commit(env, [wUpsert(env, path, { ...base, status: 'failed', messageId: null, error: error.slice(0, 300) })]);
    await audit(env, `report.${kind}.failed`, range.from);
    return { status: 'failed', logId, error };
  };
  if (!env.RESEND_API_KEY || !env.RESEND_FROM_EMAIL) return fail('Resend is not configured (API key or sender address missing).');
  if (!recipient) return fail('No Principal email address is configured.');
  try {
    await commit(env, [wUpsert(env, path, { ...base, status: 'sending', messageId: null, error: null })]);
    const report = await buildReport(env, settings, range);
    const attachments = settings.attachPdf ? [{ filename: `discipline-report-${range.from}_${range.to}.pdf`, content: toB64(await reportPdf(report)) }] : [];
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': `${logId}-a${attempts}` },
      body: JSON.stringify({ from: env.RESEND_FROM_EMAIL, to: [recipient], subject: subject(report, kind === 'test'), html: emailHtml(report, attachments.length > 0), attachments }),
    });
    const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!res.ok || !body.id) return fail(`Resend rejected the email (${res.status}): ${body.message ?? 'unknown error'}`);
    await commit(env, [wUpsert(env, path, { ...base, status: 'sent', messageId: body.id, error: null })]);
    await audit(env, `report.${kind}.sent`, range.from);
    return { status: 'sent', logId, messageId: body.id };
  } catch (e) {
    return fail(e instanceof Error ? e.message : 'Unexpected error while sending.');
  }
}
