import type { Env } from '../../_lib/env';
import { json } from '../../_lib/http';
import { clearedCookie } from '../../_lib/session';

export const onRequestPost: PagesFunction<Env> = async () => json({ ok: true }, 200, { 'Set-Cookie': clearedCookie() });
