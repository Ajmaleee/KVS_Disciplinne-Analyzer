import type { Env } from '../_lib/env';
import { json } from '../_lib/http';
import { readCookie, SESSION_COOKIE, verifySessionToken } from '../_lib/session';
import { getAuthState } from '../_lib/auth';

const PUBLIC = new Set(['/api/auth/login']);

/** Every /api route requires a valid session, except login. Also blocks cross-site writes. */
export const onRequest: PagesFunction<Env> = async (ctx) => {
  const url = new URL(ctx.request.url);
  const method = ctx.request.method;

  if (method !== 'GET' && method !== 'HEAD') {
    const origin = ctx.request.headers.get('Origin');
    if (origin && origin !== url.origin) return json({ error: 'Cross-origin request blocked.' }, 403);
    if (!ctx.request.headers.get('Content-Type')?.includes('application/json') && !url.pathname.startsWith('/api/upload')) {
      return json({ error: 'Unsupported content type.' }, 415);
    }
  }

  if (PUBLIC.has(url.pathname)) return ctx.next();

  try {
    const state = await getAuthState(ctx.env);
    const token = readCookie(ctx.request.headers.get('Cookie'), SESSION_COOKIE);
    const session = await verifySessionToken(ctx.env.SESSION_SECRET, token, state.sessionVersion);
    if (!session) return json({ error: 'Session expired. Please sign in again.' }, 401);
  } catch {
    return json({ error: 'Could not verify your session. Try again shortly.' }, 503);
  }
  return ctx.next();
};
