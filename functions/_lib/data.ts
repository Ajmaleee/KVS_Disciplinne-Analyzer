import type { Env } from './env';
import { queryDocs } from './firestore';
import { computeStats, type SlimRecord } from '../../shared/analytics';
import type { Range } from '../../shared/periods';

const FIELDS = ['studentId', 'studentName', 'class', 'section', 'reason', 'caughtDate', 'duplicateStatus', 'uncertain'];
export async function fetchRecords(env: Env, r: Range, extra: string[] = []): Promise<(SlimRecord & Record<string, unknown>)[]> {
  const docs = await queryDocs(env, 'records', {
    filters: [{ field: 'caughtDate', op: 'GREATER_THAN_OR_EQUAL', value: r.from }, { field: 'caughtDate', op: 'LESS_THAN_OR_EQUAL', value: r.to }],
    select: [...FIELDS, ...extra],
  });
  return docs as unknown as (SlimRecord & Record<string, unknown>)[];
}
export async function statsFor(env: Env, r: Range, dedupe = false) {
  return computeStats(await fetchRecords(env, r), dedupe);
}
