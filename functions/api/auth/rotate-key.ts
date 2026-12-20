import type { Env } from '../../_lib/env';
import { json } from '../../_lib/http';
import { getAuthState, isRateLimited, recordFailure, rotateAccessKey } from '../../_lib/auth';
import { secretsMatch } from '../../_lib/crypto';
import { clearedCookie } from '../../_lib/session';

/** Administrator-only. The shared school key is never enough to call this. */
export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const ip = `admin:${request.headers.get('CF-Connecting-IP') ?? 'unknown'}`;
  let adminKey = '', newKey = '';
  try {
    const b = (await request.json()) as { adminKey?: unknown; newKey?: unknown };
    adminKey = typeof b.adminKey === 'string' ? b.adminKey : '';
    newKey = typeof b.newKey === 'string' ? b.newKey : '';
  } catch { return json({ error: 'Invalid request.' }, 400); }

  if (newKey.length < 10 || newKey.length > 100) return json({ error: 'The new key must be 10 to 100 characters.' }, 400);
  try {
    if (await isRateLimited(env, ip)) return json({ error: 'Too many attempts. Try again later.' }, 429);
    if (!env.ADMIN_KEY || !(await secretsMatch(adminKey, env.ADMIN_KEY))) {
      await recordFailure(env, ip);
      return json({ error: 'The administrator key is not correct.' }, 403);
    }
    await rotateAccessKey(env, newKey, await getAuthState(env));
    // The new key is never echoed back. All sessions, including this one, are now invalid.
    return json({ ok: true }, 200, { 'Set-Cookie': clearedCookie() });
  } catch {
    return json({ error: 'Could not rotate the key. Nothing was changed.' }, 503);
  }
};
