import type { Env } from './env';
import { getDoc, setDoc } from './firestore';
import { b64url, fromB64url, hashKey, secretsMatch, sha256Hex, constantTimeEqual } from './crypto';

export interface AuthState { keyHash: string | null; salt: string | null; sessionVersion: number }

export async function getAuthState(env: Env): Promise<AuthState> {
  const d = await getDoc(env, 'system/auth');
  return {
    keyHash: (d?.keyHash as string) ?? null,
    salt: (d?.salt as string) ?? null,
    sessionVersion: (d?.sessionVersion as number) ?? 1,
  };
}

/** Before the first rotation the key comes from the ACCESS_KEY secret; afterwards from a PBKDF2 hash. */
export async function checkAccessKey(env: Env, state: AuthState, candidate: string): Promise<boolean> {
  if (state.keyHash && state.salt) {
    const h = await hashKey(candidate, fromB64url(state.salt));
    return constantTimeEqual(fromB64url(h), fromB64url(state.keyHash));
  }
  return secretsMatch(candidate, env.ACCESS_KEY);
}

export async function rotateAccessKey(env: Env, newKey: string, state: AuthState): Promise<void> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  await setDoc(env, 'system/auth', {
    keyHash: await hashKey(newKey, salt),
    salt: b64url(salt),
    sessionVersion: state.sessionVersion + 1, // invalidates every existing session
    rotatedAt: new Date().toISOString(),
  });
}

const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;

/** Returns false when the caller is blocked. Counts only failed attempts. */
export async function isRateLimited(env: Env, ip: string, now = Date.now()): Promise<boolean> {
  const d = await getDoc(env, `rateLimits/${await sha256Hex(ip)}`);
  if (!d) return false;
  return now - (d.windowStart as number) < WINDOW_MS && (d.count as number) >= MAX_ATTEMPTS;
}

export async function recordFailure(env: Env, ip: string, now = Date.now()): Promise<void> {
  const id = `rateLimits/${await sha256Hex(ip)}`;
  const d = await getDoc(env, id);
  const fresh = !d || now - (d.windowStart as number) >= WINDOW_MS;
  await setDoc(env, id, { windowStart: fresh ? now : (d!.windowStart as number), count: fresh ? 1 : (d!.count as number) + 1 });
}

export async function clearFailures(env: Env, ip: string): Promise<void> {
  await setDoc(env, `rateLimits/${await sha256Hex(ip)}`, { windowStart: 0, count: 0 });
}
