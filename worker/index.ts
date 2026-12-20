import type { Env } from '../functions/_lib/env';
import { loadSettings } from '../functions/_lib/settings';
import { sendReport } from '../functions/_lib/send';
import { dueReport } from '../shared/schedule';

/** Runs every 30 minutes. Sends the previous Monday-Sunday report once the configured IST time has passed. */
export default {
  async scheduled(_event: ScheduledEvent, env: Env): Promise<void> {
    const settings = await loadSettings(env);
    const range = dueReport(settings);
    if (!range) return;
    const result = await sendReport(env, range, 'scheduled'); // idempotent per week; retries failures on later ticks
    console.log(JSON.stringify({ range, ...result }));
  },
};
