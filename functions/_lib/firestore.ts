import type { Env } from './env';
import { b64url } from './crypto';

type FsValue =
  | { stringValue: string } | { integerValue: string } | { doubleValue: number }
  | { booleanValue: boolean } | { nullValue: null } | { timestampValue: string };
export type Plain = Record<string, string | number | boolean | null>;

export function toFields(data: Plain): Record<string, FsValue> {
  const out: Record<string, FsValue> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v === null) out[k] = { nullValue: null };
    else if (typeof v === 'string') out[k] = { stringValue: v };
    else if (typeof v === 'boolean') out[k] = { booleanValue: v };
    else out[k] = Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  }
  return out;
}

export function fromFields(fields: Record<string, Record<string, unknown>> = {}): Plain {
  const out: Plain = {};
  for (const [k, v] of Object.entries(fields)) {
    if ('stringValue' in v) out[k] = v.stringValue as string;
    else if ('integerValue' in v) out[k] = Number(v.integerValue);
    else if ('doubleValue' in v) out[k] = v.doubleValue as number;
    else if ('booleanValue' in v) out[k] = v.booleanValue as boolean;
    else if ('timestampValue' in v) out[k] = v.timestampValue as string;
    else if ('arrayValue' in v) out[k] = JSON.stringify((((v.arrayValue as { values?: { stringValue?: string }[] }).values) ?? []).map((x) => x.stringValue ?? ''));
    else out[k] = null;
  }
  return out;
}

let cached: { token: string; expires: number } | null = null;

function pemToDer(pem: string): ArrayBuffer {
  const body = pem.replace(/\\n/g, '\n').replace(/-----[A-Z ]+-----/g, '').replace(/\s+/g, '');
  const bin = atob(body);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0)).buffer;
}

/** OAuth2 access token from a service account, signed with Web Crypto (no Admin SDK). */
export async function getAccessToken(env: Env): Promise<string> {
  const nowMs = Date.now();
  if (cached && cached.expires > nowMs + 60_000) return cached.token;
  const now = Math.floor(nowMs / 1000);
  const enc = new TextEncoder();
  const header = b64url(enc.encode(JSON.stringify({ alg: 'RS256', typ: 'JWT' })));
  const claims = b64url(
    enc.encode(JSON.stringify({
      iss: env.FIREBASE_CLIENT_EMAIL,
      scope: 'https://www.googleapis.com/auth/datastore',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    })),
  );
  const key = await crypto.subtle.importKey(
    'pkcs8', pemToDer(env.FIREBASE_PRIVATE_KEY), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign'],
  );
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc.encode(`${header}.${claims}`));
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${header}.${claims}.${b64url(sig)}`,
    }),
  });
  if (!res.ok) throw new Error(`Firestore auth failed (${res.status})`);
  const json = (await res.json()) as { access_token: string; expires_in: number };
  cached = { token: json.access_token, expires: nowMs + json.expires_in * 1000 };
  return json.access_token;
}

const base = (env: Env) =>
  `https://firestore.googleapis.com/v1/projects/${env.FIRESTORE_PROJECT_ID}/databases/(default)/documents`;

export async function getDoc(env: Env, path: string): Promise<Plain | null> {
  const res = await fetch(`${base(env)}/${path}`, { headers: { Authorization: `Bearer ${await getAccessToken(env)}` } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Firestore read failed (${res.status})`);
  const doc = (await res.json()) as { fields?: Record<string, Record<string, unknown>> };
  return fromFields(doc.fields);
}

/** Creates or merges the given fields into a document. */
export async function setDoc(env: Env, path: string, data: Plain): Promise<void> {
  const mask = Object.keys(data).map((k) => `updateMask.fieldPaths=${encodeURIComponent(k)}`).join('&');
  const res = await fetch(`${base(env)}/${path}?${mask}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${await getAccessToken(env)}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: toFields(data) }),
  });
  if (!res.ok) throw new Error(`Firestore write failed (${res.status})`);
}

// ---------- queries, counts and atomic writes ----------
const docName = (env: Env, path: string) => `projects/${env.FIRESTORE_PROJECT_ID}/databases/(default)/documents/${path}`;
export type Filter = { field: string; op: 'EQUAL' | 'GREATER_THAN_OR_EQUAL' | 'LESS_THAN_OR_EQUAL'; value: string | number | boolean };
const where = (fs: Filter[]) => {
  const f = fs.map((x) => ({ fieldFilter: { field: { fieldPath: x.field }, op: x.op, value: toFields({ v: x.value }).v } }));
  return f.length === 0 ? undefined : f.length === 1 ? f[0] : { compositeFilter: { op: 'AND', filters: f } };
};
async function post(env: Env, suffix: string, body: unknown): Promise<unknown> {
  const res = await fetch(`${base(env)}${suffix}`, {
    method: 'POST', headers: { Authorization: `Bearer ${await getAccessToken(env)}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  if (!res.ok) { const e = new Error(`Firestore request failed (${res.status})`) as Error & { status: number }; e.status = res.status; throw e; }
  return res.json();
}

export interface QueryOpts { filters?: Filter[]; select?: string[]; orderBy?: { field: string; desc?: boolean }; limit?: number }
export async function queryDocs(env: Env, collection: string, o: QueryOpts = {}): Promise<(Plain & { _id: string })[]> {
  const sq: Record<string, unknown> = { from: [{ collectionId: collection }], where: where(o.filters ?? []), limit: o.limit ?? 20000 };
  if (o.select) sq.select = { fields: o.select.map((fieldPath) => ({ fieldPath })) };
  if (o.orderBy) sq.orderBy = [{ field: { fieldPath: o.orderBy.field }, direction: o.orderBy.desc ? 'DESCENDING' : 'ASCENDING' }];
  const rows = (await post(env, ':runQuery', { structuredQuery: sq })) as { document?: { name: string; fields?: Record<string, Record<string, unknown>> } }[];
  return rows.filter((r) => r.document).map((r) => ({ ...fromFields(r.document!.fields), _id: r.document!.name.split('/').pop()! }));
}

export async function countDocs(env: Env, collection: string, filters: Filter[] = []): Promise<number> {
  const out = (await post(env, ':runAggregationQuery', {
    structuredAggregationQuery: { structuredQuery: { from: [{ collectionId: collection }], where: where(filters) }, aggregations: [{ alias: 'c', count: {} }] },
  })) as { result?: { aggregateFields: { c: { integerValue: string } } } }[];
  return Number(out[0]?.result?.aggregateFields.c.integerValue ?? 0);
}

export type Write = Record<string, unknown>;
/** Append-only create: fails with 409 if the document already exists. */
export const wCreate = (env: Env, path: string, data: Plain): Write => ({ update: { name: docName(env, path), fields: toFields(data) }, currentDocument: { exists: false } });
export const wUpsert = (env: Env, path: string, data: Plain, increments?: Record<string, number>): Write => ({
  update: { name: docName(env, path), fields: toFields(data) }, updateMask: { fieldPaths: Object.keys(data) },
  ...(increments ? { updateTransforms: Object.entries(increments).map(([fieldPath, n]) => ({ fieldPath, increment: { integerValue: String(n) } })) } : {}),
});
export async function commit(env: Env, writes: Write[]): Promise<void> {
  for (let i = 0; i < writes.length; i += 400) await post(env, ':commit', { writes: writes.slice(i, i + 400) });
}
export const isConflict = (e: unknown) => (e as { status?: number })?.status === 409;

export async function audit(env: Env, action: string, detail = ''): Promise<void> {
  try { await commit(env, [wCreate(env, `auditLogs/${crypto.randomUUID()}`, { action, detail: detail.slice(0, 300), at: new Date().toISOString() })]); } catch { /* audit must not break the request */ }
}
