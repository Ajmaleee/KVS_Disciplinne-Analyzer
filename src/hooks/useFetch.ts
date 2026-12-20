import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';

export function useFetch<T>(path: string | null) {
  const { expire } = useAuth();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(!!path);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!path) { setLoading(false); return; }
    let live = true;
    setLoading(true); setError('');
    api<T>(path).then((d) => { if (live) { setData(d); setLoading(false); } })
      .catch((e) => { if (!live) return; if (e instanceof ApiError && e.status === 401) expire(); setError(e instanceof Error ? e.message : 'Failed to load.'); setLoading(false); });
    return () => { live = false; };
  }, [path, tick, expire]);

  return { data, error, loading, reload: useCallback(() => setTick((t) => t + 1), []) };
}
