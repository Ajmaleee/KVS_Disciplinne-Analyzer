import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { onRequestPost as upload } from '../functions/api/upload';
import { onRequestGet as stats } from '../functions/api/stats';
import { onRequestPost as login } from '../functions/api/auth/login';
import { onRequest as middleware } from '../functions/api/_middleware';
import { sendReport } from '../functions/_lib/send';
import { createSessionToken } from '../functions/_lib/session';
import { todayIST } from '../shared/periods';

type Fields = Record<string, Record<string, unknown>>;
let store: Map<string, Fields>;
let orCalls: any[] = [], anthropicCalls: any[] = [], failModels = new Set<string>(), geminiCalls = 0, geminiRecords: unknown[] = [], resendFail = false, resendSent: { to: string[]; subject: string; attachments: unknown[] }[] = [];
const valueOf = (f: Record<string, unknown> | undefined) => (f ? (f.stringValue ?? (f.integerValue !== undefined ? Number(f.integerValue) : f.doubleValue ?? f.booleanValue ?? null)) : undefined);
const idOf = (p: string) => p.split('/').pop()!;

function matches(fields: Fields, f: any): boolean {
  if (f.compositeFilter) return f.compositeFilter.filters.every((x: any) => matches(fields, x));
  const { field, op, value } = f.fieldFilter, a = valueOf(fields[field.fieldPath]), b = valueOf(value);
  if (a === undefined) return false;
  return op === 'EQUAL' ? a === b : op === 'GREATER_THAN_OR_EQUAL' ? a! >= b! : a! <= b!;
}
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { 'Content-Type': 'application/json' } });

async function fakeFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = String(input), body = init?.body && typeof init.body === 'string' ? init.body : '';
  if (url.includes('oauth2.googleapis.com')) return json({ access_token: 't', expires_in: 3600 });
  if (url.includes('openrouter.ai/api/v1/models')) return json({ data: [
    { id: 'free/small:free', name: 'Small', context_length: 8000, pricing: { prompt: '0', completion: '0' }, architecture: { input_modalities: ['text', 'image'], output_modalities: ['text'] } },
    { id: 'free/big:free', name: 'Big', context_length: 131000, pricing: { prompt: '0', completion: '0' }, architecture: { input_modalities: ['text', 'image'], output_modalities: ['text'] } },
    { id: 'free/textonly:free', name: 'Text', context_length: 999999, pricing: { prompt: '0', completion: '0' }, architecture: { input_modalities: ['text'], output_modalities: ['text'] } },
    { id: 'paid/vision', name: 'Paid', context_length: 200000, pricing: { prompt: '0.01', completion: '0.02' }, architecture: { input_modalities: ['text', 'image'], output_modalities: ['text'] } },
  ] });
  if (url.includes('api.anthropic.com')) { anthropicCalls.push({ headers: init?.headers, body: JSON.parse(body) }); return json({ content: [{ type: 'text', text: JSON.stringify({ records: geminiRecords }) }] }); }
  if (url.includes('openrouter.ai')) {
    if (failModels.has(JSON.parse(body).model)) return json({ error: 'down' }, 500);
    orCalls.push({ headers: init?.headers, body: JSON.parse(body) });
    return json({ choices: [{ message: { content: JSON.stringify({ records: geminiRecords }) } }] });
  }
  if (url.includes('generativelanguage')) { geminiCalls++; return json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ records: geminiRecords }) }] } }] }); }
  if (url.includes('api.resend.com')) {
    if (resendFail) return json({ message: 'domain not verified' }, 403);
    const b = JSON.parse(body); resendSent.push(b); return json({ id: `msg_${resendSent.length}` });
  }
  const docs = url.split('/documents')[1] ?? '';
  const path = docs.split('?')[0].replace(/^\//, ''), query = docs.split('?')[1] ?? '';
  if (docs.startsWith(':commit')) {
    const writes = JSON.parse(body).writes as any[];
    for (const w of writes) if (w.currentDocument?.exists === false && store.has(w.update.name.split('/documents/')[1])) return json({ error: 'exists' }, 409);
    for (const w of writes) {
      const p = w.update.name.split('/documents/')[1], cur = store.get(p) ?? {};
      const next: Fields = w.updateMask ? { ...cur } : {};
      for (const k of w.updateMask?.fieldPaths ?? Object.keys(w.update.fields)) next[k] = w.update.fields[k];
      for (const t of w.updateTransforms ?? []) next[t.fieldPath] = { integerValue: String(Number(valueOf(cur[t.fieldPath]) ?? 0) + Number(t.increment.integerValue)) };
      store.set(p, next);
    }
    return json({});
  }
  if (docs.startsWith(':runQuery') || docs.startsWith(':runAggregationQuery')) {
    const agg = docs.startsWith(':runAggregationQuery'), sq = agg ? JSON.parse(body).structuredAggregationQuery.structuredQuery : JSON.parse(body).structuredQuery;
    let rows = [...store.entries()].filter(([p]) => p.startsWith(`${sq.from[0].collectionId}/`)).filter(([, f]) => !sq.where || matches(f, sq.where));
    if (agg) return json([{ result: { aggregateFields: { c: { integerValue: String(rows.length) } } } }]);
    if (sq.orderBy) { const o = sq.orderBy[0]; rows.sort((a, b) => String(valueOf(a[1][o.field.fieldPath])).localeCompare(String(valueOf(b[1][o.field.fieldPath])), undefined, { numeric: true }) * (o.direction === 'DESCENDING' ? -1 : 1)); }
    rows = rows.slice(0, sq.limit);
    return json(rows.length ? rows.map(([p, f]) => ({ document: { name: `x/documents/${p}`, fields: sq.select ? Object.fromEntries(sq.select.fields.map((s: any) => [s.fieldPath, f[s.fieldPath]]).filter(([, v]: any) => v)) : f } })) : [{}]);
  }
  if (init?.method === 'PATCH') { const f = JSON.parse(body).fields, cur = store.get(path) ?? {}; query.split('&').forEach((q) => { const k = decodeURIComponent(q.split('=')[1]); cur[k] = f[k]; }); store.set(path, cur); return json({}); }
  return store.has(path) ? json({ fields: store.get(path) }) : json({}, 404);
}

let env: any;
beforeAll(async () => {
  const kp = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const der = new Uint8Array(await crypto.subtle.exportKey('pkcs8', kp.privateKey)); let bin = ''; der.forEach((b) => (bin += String.fromCharCode(b)));
  const privateKey = `-----BEGIN PRIVATE KEY-----\n${btoa(bin)}\n-----END PRIVATE KEY-----`;
  env = { FIRESTORE_PROJECT_ID: 'p', FIREBASE_CLIENT_EMAIL: 'a@b.c', FIREBASE_PRIVATE_KEY: privateKey, SESSION_SECRET: 's'.repeat(40), ACCESS_KEY: 'school-key', ADMIN_KEY: 'admin', GEMINI_API_KEY: 'g', RESEND_API_KEY: 'r', RESEND_FROM_EMAIL: 'reports@school.test', PRINCIPAL_EMAIL: 'principal@school.test' }; });
beforeEach(() => { store = new Map(); geminiCalls = 0; orCalls = []; anthropicCalls = []; failModels = new Set(); resendFail = false; resendSent = []; vi.stubGlobal('fetch', fakeFetch);
  geminiRecords = [
    { studentName: 'Asha Test', class: '8', section: 'A', reason: 'Missing ID card', originalReason: 'no id', confidence: 0.95 },
    { studentName: 'asha  test', class: 'VIII', section: 'a', reason: 'missing id card', originalReason: 'ID missing', confidence: 0.9 },
    { studentName: null, class: '6', section: null, reason: 'Improper footwear', originalReason: 'shoes', confidence: 0.5 },
    { studentName: 'Bhanu Test', class: '10', section: 'B', reason: 'Improper footwear', originalReason: 'shoes not proper', confidence: 0.92 },
  ]; });

const form = (key: string, date = todayIST(), n = 1, type = 'image/jpeg') => {
  const f = new FormData(); for (let i = 0; i < n; i++) f.append('images', new File([new Uint8Array([1, 2, 3])], `p${i}.jpg`, { type }));
  f.append('caughtDate', date); f.append('uploadKey', key); return new Request('https://x/api/upload', { method: 'POST', body: f });
};
const up = (req: Request) => upload({ request: req, env } as any) as Promise<Response>;

describe('upload pipeline', () => {
  it('saves records, flags duplicates and uncertain rows, creates one student per person', async () => {
    const res = await up(form(crypto.randomUUID())); const d: any = await res.json();
    expect(res.status).toBe(200);
    expect(d).toMatchObject({ status: 'completed', extractedCount: 4, duplicateCount: 1, uncertainCount: 1 });
    const students = [...store.keys()].filter((k) => k.startsWith('students/'));
    expect(students).toHaveLength(2); // Asha (twice, same student) and Bhanu; the unnamed row creates no student
    const asha = [...store.entries()].find(([k, v]) => k.startsWith('students/') && valueOf(v.name) === 'Asha Test')![1];
    expect(valueOf(asha.totalRecordedIncidents)).toBe(2);
    expect(JSON.parse(valueOf(store.get('system/reasons')!.list) as string)).toEqual([]); // the four standard categories are built in, not learned
    expect(d.newCategories).toEqual([]);
    expect(d.records.filter((r: any) => r.studentName?.toLowerCase().startsWith('asha')).every((r: any) => r.reason === 'Missing ID card')).toBe(true); // case variants unified
  });
  it('is idempotent: the same upload key is rejected without calling Gemini again', async () => {
    const key = crypto.randomUUID(); await up(form(key)); const calls = geminiCalls;
    const again = await up(form(key));
    expect(again.status).toBe(409); expect(geminiCalls).toBe(calls);
  });
  it('appends: a second upload the same day adds records, flags repeats, and never overwrites', async () => {
    await up(form(crypto.randomUUID()));
    const d: any = await (await up(form(crypto.randomUUID()))).json();
    expect(d.duplicateCount).toBe(3); // Asha x2 and Bhanu already recorded that day
    expect([...store.keys()].filter((k) => k.startsWith('records/'))).toHaveLength(8);
    const asha = [...store.entries()].find(([k, v]) => k.startsWith('students/') && valueOf(v.name) === 'Asha Test')![1];
    expect(valueOf(asha.totalRecordedIncidents)).toBe(4);
  });
  it('rejects bad input before doing any work', async () => {
    expect((await up(form('not-a-uuid'))).status).toBe(400);
    expect((await up(form(crypto.randomUUID(), '2999-01-01'))).status).toBe(400);
    expect((await up(form(crypto.randomUUID(), todayIST(), 1, 'application/pdf'))).status).toBe(415);
    expect((await up(form(crypto.randomUUID(), todayIST(), 11))).status).toBe(400);
    expect(geminiCalls).toBe(0);
  });
  it('a photo with no list produces a completed upload with zero records, not an error', async () => {
    geminiRecords = []; const d: any = await (await up(form(crypto.randomUUID()))).json();
    expect(d).toMatchObject({ status: 'completed', extractedCount: 0 });
  });
  it('dashboard stats reflect the upload, with raw and duplicate-adjusted figures', async () => {
    await up(form(crypto.randomUUID()));
    const t = todayIST(), get = async (extra = '') => (await ((await stats({ request: new Request(`https://x/api/stats?from=${t}&to=${t}${extra}`), env } as any)) as Response).json()) as any;
    const raw = await get(), adj = await get('&dedupe=1');
    expect(raw.totals).toMatchObject({ today: 4, allTime: 4, uniqueStudents: 2, possibleDuplicates: 1 });
    expect(raw.stats).toMatchObject({ entries: 4, uniqueStudents: 2, uniqueStudentDays: 2, possibleDuplicates: 1 });
    expect(adj.stats).toMatchObject({ rawEntries: 4, entries: 3 });
    expect(raw.stats.byClass.map((c: any) => c.class)).toEqual(['6', '8', '10']);
  });
});

import { onRequestPut as putAi, onRequestGet as getAi } from '../functions/api/ai/config';
import { onRequestGet as listModels } from '../functions/api/ai/models';
import { validateAiConfig } from '../shared/ai';
const store_ai = (c: unknown) => store.set('system/ai', { json: { stringValue: JSON.stringify(c) } });
const upWith = async (e: any) => ((await upload({ request: form(crypto.randomUUID()), env: e } as any)) as Response).json() as Promise<any>;

describe('categories end to end', () => {
  const recs = (...rows: [string, string, string][]) => rows.map(([name, reason, original]) => ({ studentName: name, class: '8', section: 'A', reason, originalReason: original, confidence: 0.95 }));
  it('maps by meaning, creates a new category once, and remembers it for later uploads', async () => {
    geminiRecords = recs(['Ravi Test', 'Uniform problem', 'sandals'], ['Sam Test', 'Untrimmed nails', 'nails not cut'], ['Tia Test', 'untrimmed nail', 'nails']);
    const d1: any = await up(form(crypto.randomUUID())).then((r) => r.json());
    expect(d1.records.map((r: any) => r.reason)).toEqual(['Improper footwear', 'Untrimmed nails', 'Untrimmed nails']);
    expect(d1.newCategories).toEqual(['Untrimmed nails']);
    expect(JSON.parse(valueOf(store.get('system/reasons')!.list) as string)).toEqual(['Untrimmed nails']);
    geminiRecords = recs(['Una Test', 'UNTRIMMED NAILS', 'nails again']);
    const d2: any = await up(form(crypto.randomUUID())).then((r) => r.json());
    expect(d2.records[0].reason).toBe('Untrimmed nails'); expect(d2.newCategories).toEqual([]);
  });
  it('same student with two different violations on one day is not a duplicate; the same one twice is', async () => {
    geminiRecords = recs(['Ravi Test', 'x', 'shoes'], ['Ravi Test', 'x', 'no id'], ['Ravi Test', 'x', 'sandals']);
    const d: any = await up(form(crypto.randomUUID())).then((r) => r.json());
    expect(d.records.map((r: any) => r.duplicateStatus)).toEqual(['none', 'none', 'possible_duplicate']);
  });
});

describe('AI model selection', () => {
  const orEnv = () => ({ ...env, OPENROUTER_API_KEY: 'sk-or-test' });
  it('default is auto-free: picks the largest-context FREE image model, ignoring paid and text-only', async () => {
    const d = await upWith(orEnv());
    expect(d.extractedCount).toBe(4); expect(orCalls[0].body.model).toBe('free/big:free');
    expect(orCalls[0].body.messages[0].content[1].image_url.url).toMatch(/^data:image\/jpeg;base64,/);
    expect(orCalls[0].body.provider).toBeUndefined();
    expect(valueOf(store.get(`uploadBatches/${d.batchId}`)!.aiModel)).toBe('openrouter:free/big:free');
  });
  it('auto-free falls back to the next free model when the first one is down', async () => {
    failModels.add('free/big:free'); const d = await upWith(orEnv());
    expect(d.status).toBe('completed'); expect(orCalls.map((c) => c.body.model)).toEqual(['free/small:free']);
  });
  it('privacy mode asks OpenRouter to avoid providers that store or train on data', async () => {
    store_ai({ primary: { provider: 'openrouter', model: 'free/big:free' }, fallback: null, privacyStrict: true });
    await upWith(orEnv()); expect(orCalls[0].body.provider).toEqual({ data_collection: 'deny' });
  });
  it('uses Claude directly when selected, with the fallback ready if it fails', async () => {
    store_ai({ primary: { provider: 'anthropic', model: 'claude-sonnet-5-5' }, fallback: { provider: 'openrouter', model: 'auto-free' }, privacyStrict: false });
    const d = await upWith({ ...orEnv(), ANTHROPIC_API_KEY: 'sk-ant-test' });
    expect(anthropicCalls).toHaveLength(1); expect(orCalls).toHaveLength(0); expect(d.extractedCount).toBe(4);
    expect(anthropicCalls[0].headers['x-api-key']).toBe('sk-ant-test'); expect(anthropicCalls[0].body.model).toBe('claude-sonnet-5-5');
    expect(anthropicCalls[0].body.messages[0].content[0]).toMatchObject({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg' } });
  });
  it('falls through to the fallback when the primary provider key is missing', async () => {
    store_ai({ primary: { provider: 'anthropic', model: 'claude-sonnet-5-5' }, fallback: { provider: 'openrouter', model: 'auto-free' }, privacyStrict: false });
    const d = await upWith(orEnv()); expect(d.status).toBe('completed'); expect(anthropicCalls).toHaveLength(0); expect(orCalls).toHaveLength(1);
  });
  it('reports clearly when no model can be used', async () => {
    const d = await upWith({ ...env, OPENROUTER_API_KEY: undefined, ANTHROPIC_API_KEY: undefined, GEMINI_API_KEY: undefined });
    expect(d.status).toBe('failed'); expect(d.errors[0]).toMatch(/key .* is not set/i);
  });
  it('config validation', () => {
    expect(validateAiConfig({ primary: { provider: 'gemini', model: 'auto-free' } }).error).toBeTruthy();
    expect(validateAiConfig({ primary: { provider: 'x', model: 'm' } }).error).toBeTruthy();
    expect(validateAiConfig({ primary: { provider: 'openrouter', model: 'a b' } }).error).toBeTruthy();
    expect(validateAiConfig({ primary: { provider: 'anthropic', model: 'claude-opus-5-5' }, fallback: { provider: 'openrouter', model: 'auto-free' } }).ok?.fallback?.model).toBe('auto-free');
  });
  it('model list endpoint returns only image-capable models, free first', async () => {
    const d: any = await (await (listModels as any)({ env })).json();
    expect(d.models.map((m: any) => m.id)).toEqual(['free/big:free', 'free/small:free', 'paid/vision']);
    expect(d.models[0].free).toBe(true); expect(d.models[2].free).toBe(false);
  });
  it('changing the model requires the administrator key and an available provider key', async () => {
    const put = (body: unknown, e = { ...env, OPENROUTER_API_KEY: 'k' }) => (putAi as any)({ request: new Request('https://x/api/ai/config', { method: 'PUT', body: JSON.stringify(body) }), env: e }) as Promise<Response>;
    const cfg = { primary: { provider: 'openrouter', model: 'free/big:free' }, fallback: null, privacyStrict: false };
    expect((await put({ config: cfg, adminKey: 'wrong' })).status).toBe(403);
    expect((await put({ config: { ...cfg, primary: { provider: 'anthropic', model: 'claude-opus-5-5' } }, adminKey: 'admin' })).status).toBe(400); // no Anthropic key yet
    expect([...store.keys()]).not.toContain('system/ai');
    expect((await put({ config: cfg, adminKey: 'admin' })).status).toBe(200);
    const saved: any = await (await (getAi as any)({ env: { ...env, OPENROUTER_API_KEY: 'k' } })).json();
    expect(saved.config.primary.model).toBe('free/big:free'); expect(saved.keys).toEqual({ openrouter: true, anthropic: false, gemini: true });
    expect(JSON.stringify(saved)).not.toContain('sk-');
  });
});

describe('weekly report delivery', () => {
  const week = { from: '2026-12-14', to: '2026-12-20' };
  it('sends once per week and skips duplicates', async () => {
    const a = await sendReport(env, week, 'scheduled'), b = await sendReport(env, week, 'scheduled');
    expect(a.status).toBe('sent'); expect(b.status).toBe('skipped'); expect(resendSent).toHaveLength(1);
    expect(resendSent[0].to).toEqual(['principal@school.test']); expect(resendSent[0].attachments).toHaveLength(1);
    expect(resendSent[0].subject).toContain('Weekly School Discipline Report');
    expect(valueOf(store.get('reportLog/weekly-2026-12-14')!.messageId)).toBe('msg_1');
  });
  it('logs a failure, then a retry succeeds without double sending', async () => {
    resendFail = true; const f = await sendReport(env, week, 'scheduled');
    expect(f.status).toBe('failed'); expect(valueOf(store.get('reportLog/weekly-2026-12-14')!.status)).toBe('failed');
    resendFail = false; const r = await sendReport(env, week, 'scheduled');
    expect(r.status).toBe('sent'); expect(valueOf(store.get('reportLog/weekly-2026-12-14')!.attempts)).toBe(2); expect(resendSent).toHaveLength(1);
  });
  it('fails clearly when no Principal email is configured', async () => {
    const r = await sendReport({ ...env, PRINCIPAL_EMAIL: '' }, week, 'test'); expect(r).toMatchObject({ status: 'failed' }); expect(r.error).toContain('Principal');
  });
});

describe('access control', () => {
  const call = (headers: Record<string, string> = {}, path = '/api/stats', method = 'GET') =>
    (middleware as any)({ request: new Request(`https://x${path}`, { method, headers, body: method === 'GET' ? undefined : '{}' }), env, next: async () => new Response('ok') }) as Promise<Response>;
  it('blocks requests without a session', async () => { expect((await call()).status).toBe(401); });
  it('blocks forged cookies', async () => { expect((await call({ Cookie: 'kvs_session=abc.def' })).status).toBe(401); });
  it('allows a valid session and blocks it after key rotation', async () => {
    const cookie = { Cookie: `kvs_session=${await createSessionToken(env.SESSION_SECRET, 1)}` };
    expect((await call(cookie)).status).toBe(200);
    store.set('system/auth', { sessionVersion: { integerValue: '2' } });
    expect((await call(cookie)).status).toBe(401);
  });
  it('blocks cross-origin writes', async () => { expect((await call({ Origin: 'https://evil.example', 'Content-Type': 'application/json' }, '/api/settings', 'PUT')).status).toBe(403); });
  it('login: wrong key rejected, right key sets a hardened cookie, 5 failures lock out', async () => {
    const attempt = (key: string) => (login as any)({ request: new Request('https://x/api/auth/login', { method: 'POST', headers: { 'CF-Connecting-IP': '1.2.3.4' }, body: JSON.stringify({ key }) }), env }) as Promise<Response>;
    const ok = await attempt('school-key'); expect(ok.status).toBe(200);
    const cookie = ok.headers.get('Set-Cookie')!; expect(cookie).toMatch(/HttpOnly/); expect(cookie).toMatch(/Secure/); expect(cookie).toMatch(/SameSite=Strict/);
    for (let i = 0; i < 5; i++) expect((await attempt('wrong')).status).toBe(401);
    expect((await attempt('school-key')).status).toBe(429);
  });
});
