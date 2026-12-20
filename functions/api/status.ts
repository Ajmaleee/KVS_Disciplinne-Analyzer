import type { Env } from '../_lib/env';
import { json } from '../_lib/http';
import { getDoc, queryDocs } from '../_lib/firestore';

const VERSION = '1.0.0';
async function probe(fn: () => Promise<string>): Promise<{ ok: boolean; note: string }> {
  try { return { ok: true, note: await fn() }; } catch (e) { return { ok: false, note: e instanceof Error ? e.message : 'Failed' }; }
}
export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  const [firestore, gemini, resend, lastUpload, lastReport] = await Promise.all([
    probe(async () => { await getDoc(env, 'system/ping'); return 'Connected'; }),
    probe(async () => {
      if (!env.GEMINI_API_KEY) throw new Error('Key not set');
      const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1', { headers: { 'x-goog-api-key': env.GEMINI_API_KEY } });
      if (!r.ok) throw new Error(`Rejected (${r.status})`); return 'Connected';
    }),
    probe(async () => {
      if (!env.RESEND_API_KEY || !env.RESEND_FROM_EMAIL) throw new Error('Key or sender not set');
      const r = await fetch('https://api.resend.com/domains', { headers: { Authorization: `Bearer ${env.RESEND_API_KEY}` } });
      if (r.status === 401) return 'Key set (sending-only key; cannot be checked)'; // restricted keys cannot list domains
      if (!r.ok) throw new Error(`Rejected (${r.status})`); return 'Connected';
    }),
    queryDocs(env, 'uploadBatches', { orderBy: { field: 'uploadedAt', desc: true }, limit: 5 }).then((b) => b.find((x) => x.processingStatus !== 'failed')?.uploadedAt ?? null).catch(() => null),
    queryDocs(env, 'reportLog', { orderBy: { field: 'generatedAt', desc: true }, limit: 10 }).then((b) => b.find((x) => x.status === 'sent')?.generatedAt ?? null).catch(() => null),
  ]);
  return json({ version: VERSION, firestore, gemini, resend, lastUpload, lastReport, principalConfigured: !!env.PRINCIPAL_EMAIL });
};
