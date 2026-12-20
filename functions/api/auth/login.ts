import type { Env } from '../../_lib/env';
import { json } from '../../_lib/http';
import { createSessionToken, sessionCookie } from '../../_lib/session';
import { checkAccessKey, clearFailures, getAuthState, isRateLimited, recordFailure } from '../../_lib/auth';

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  let key = '';
  try {
    const body = (await request.json()) as { key?: unknown };
    if (typeof body.key === 'string') key = body.key.slice(0, 200);
  } catch { /* falls through to invalid */ }

  try {
    if (await isRateLimited(env, ip)) {
      return json({ error: 'Too many attempts. Wait 15 minutes and try again.' }, 429);
    }
    const state = await getAuthState(env);
    if (!key || !(await checkAccessKey(env, state, key))) {
      await recordFailure(env, ip);
      return json({ error: 'That access key is not correct.' }, 401);
    }
    await clearFailures(env, ip);
    const token = await createSessionToken(env.SESSION_SECRET, state.sessionVersion);
    return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie(token) });
  } catch {
    return json({ error: 'Sign-in is temporarily unavailable. Try again shortly.' }, 503);
  }
};
