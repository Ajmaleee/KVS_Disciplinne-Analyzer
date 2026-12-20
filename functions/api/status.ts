import type { Env } from '../_lib/env';
import { json } from '../_lib/http';
import { getDoc, queryDocs } from '../_lib/firestore';
import { hasKey, loadAiConfig } from '../_lib/vision';
import { AUTO_FREE, PROVIDER_LABEL } from '../../shared/ai';

const VERSION = '1.0.0';
async function probe(fn: () => Promise<string>): Promise<{ ok: boolean; note: string }> {
  try { return { ok: true, note: await fn() }; } catch (e) { return { ok: false, note: e instanceof Error ? e.message : 'Failed' }; }
}
export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  const [firestore, ai, resend, lastUpload, lastReport] = await Promise.all([
    probe(async () => { await getDoc(env, 'system/ping'); return 'Connected'; }),
    probe(async () => {
      const cfg = await loadAiConfig(env);
      const missing = [cfg.primary, cfg.fallback].filter((r): r is NonNullable<typeof r> => !!r).find((r) => !hasKey(env, r.provider));
      if (missing) throw new Error(`${PROVIDER_LABEL[missing.provider]} key not set`);
      return `${PROVIDER_LABEL[cfg.primary.provider]} · ${cfg.primary.model === AUTO_FREE ? 'auto (free)' : cfg.primary.model}`;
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
  return json({ version: VERSION, firestore, ai, resend, lastUpload, lastReport, principalConfigured: !!env.PRINCIPAL_EMAIL });
};
