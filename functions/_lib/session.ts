import { hmacSign, hmacVerify } from './crypto';

export const SESSION_COOKIE = 'kvs_session';
export const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours

export interface SessionPayload {
  exp: number; // unix seconds
  v: number; // session version; bumped on key rotation
}

export async function createSessionToken(secret: string, version: number, now = Date.now()): Promise<string> {
  const payload: SessionPayload = { exp: Math.floor(now / 1000) + SESSION_TTL_SECONDS, v: version };
  const body = btoa(JSON.stringify(payload));
  return `${body}.${await hmacSign(secret, body)}`;
}

export async function verifySessionToken(
  secret: string,
  token: string | undefined,
  currentVersion: number,
  now = Date.now(),
): Promise<SessionPayload | null> {
  if (!token) return null;
  const [body, sig] = token.split('.');
  if (!body || !sig || !(await hmacVerify(secret, body, sig))) return null;
  try {
    const p = JSON.parse(atob(body)) as SessionPayload;
    if (typeof p.exp !== 'number' || typeof p.v !== 'number') return null;
    if (p.exp * 1000 < now || p.v !== currentVersion) return null;
    return p;
  } catch {
    return null;
  }
}

export function sessionCookie(token: string): string {
  return `${SESSION_COOKIE}=${token}; Max-Age=${SESSION_TTL_SECONDS}; Path=/; HttpOnly; Secure; SameSite=Strict`;
}

export function clearedCookie(): string {
  return `${SESSION_COOKIE}=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Strict`;
}

export function readCookie(header: string | null, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k === name) return rest.join('=');
  }
  return undefined;
}
