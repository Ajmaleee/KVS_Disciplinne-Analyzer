import { isDate, todayIST, type Range } from '../../shared/periods';

export function parseRange(url: URL): Range | null {
  const from = url.searchParams.get('from') ?? '', to = url.searchParams.get('to') ?? '';
  return isDate(from) && isDate(to) && from <= to && to <= todayIST() ? { from, to } : null;
}
