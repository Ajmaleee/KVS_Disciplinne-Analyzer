import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, ApiError } from '@/lib/api';

type Status = 'checking' | 'in' | 'out';
interface AuthCtx { status: Status; login: (key: string) => Promise<void>; logout: () => Promise<void>; expire: () => void }

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('checking');

  useEffect(() => {
    api('/api/auth/me').then(() => setStatus('in')).catch(() => setStatus('out'));
  }, []);

  const login = useCallback(async (key: string) => {
    await api('/api/auth/login', { method: 'POST', body: { key } });
    setStatus('in');
  }, []);
  const logout = useCallback(async () => {
    await api('/api/auth/logout', { method: 'POST', body: {} }).catch(() => undefined);
    setStatus('out');
  }, []);
  const expire = useCallback(() => setStatus('out'), []);

  return <Ctx.Provider value={{ status, login, logout, expire }}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth must be used inside AuthProvider');
  return c;
}

export { ApiError };
