import type { Env } from '../../_lib/env';
import { json } from '../../_lib/http';

// Reaching this handler means the middleware accepted the session.
export const onRequestGet: PagesFunction<Env> = async () => json({ authenticated: true });
