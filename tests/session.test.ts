import { describe, expect, it } from 'vitest';
import { createSessionToken, readCookie, verifySessionToken, SESSION_TTL_SECONDS } from '../functions/_lib/session';
import { hashKey, secretsMatch, fromB64url } from '../functions/_lib/crypto';

const SECRET = 'test-secret-test-secret-test-secret';

describe('session tokens', () => {
  it('accepts a fresh token', async () => {
    const t = await createSessionToken(SECRET, 1);
    expect(await verifySessionToken(SECRET, t, 1)).not.toBeNull();
  });
  it('rejects a tampered token', async () => {
    const t = await createSessionToken(SECRET, 1);
    expect(await verifySessionToken(SECRET, t.slice(0, -2) + 'xx', 1)).toBeNull();
  });
  it('rejects a token signed with another secret', async () => {
    const t = await createSessionToken('other-secret-other-secret-other', 1);
    expect(await verifySessionToken(SECRET, t, 1)).toBeNull();
  });
  it('rejects an expired token', async () => {
    const now = Date.now();
    const t = await createSessionToken(SECRET, 1, now);
    expect(await verifySessionToken(SECRET, t, 1, now + (SESSION_TTL_SECONDS + 5) * 1000)).toBeNull();
  });
  it('rejects tokens from before a key rotation', async () => {
    const t = await createSessionToken(SECRET, 1);
    expect(await verifySessionToken(SECRET, t, 2)).toBeNull();
  });
  it('rejects missing or malformed tokens', async () => {
    expect(await verifySessionToken(SECRET, undefined, 1)).toBeNull();
    expect(await verifySessionToken(SECRET, 'garbage', 1)).toBeNull();
  });
});

describe('helpers', () => {
  it('reads cookies', () => {
    expect(readCookie('a=1; kvs_session=abc.def; b=2', 'kvs_session')).toBe('abc.def');
    expect(readCookie(null, 'x')).toBeUndefined();
  });
  it('matches equal secrets only', async () => {
    expect(await secretsMatch('abc', 'abc')).toBe(true);
    expect(await secretsMatch('abc', 'abd')).toBe(false);
    expect(await secretsMatch('abc', 'abcd')).toBe(false);
  });
  it('hashes deterministically per salt', async () => {
    const s = new Uint8Array(16).fill(7);
    expect(await hashKey('k', s)).toBe(await hashKey('k', s));
    expect(await hashKey('k', s)).not.toBe(await hashKey('k', new Uint8Array(16).fill(8)));
    expect(fromB64url(await hashKey('k', s)).length).toBe(32);
  });
});
