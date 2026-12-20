import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';

export default function Login() {
  const { login } = useAuth();
  const [key, setKey] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!key || busy) return;
    setBusy(true); setError('');
    try { await login(key); }
    catch (err) { setError(err instanceof Error ? err.message : 'Sign-in failed.'); setBusy(false); }
  }

  return (
    <div className="min-h-screen grid place-items-center px-4 bg-paper-warm">
      <div className="w-full max-w-sm">
        <div className="flex items-center gap-3 mb-6">
          <div className="h-11 w-11 rounded bg-kvs grid place-items-center font-semibold" aria-hidden>KD</div>
          <div>
            <h1 className="text-lg font-semibold leading-tight">Discipline Analytics</h1>
            <p className="text-sm text-ink-mute">Kendriya Vidyalaya</p>
          </div>
        </div>
        <form onSubmit={submit} className="panel p-6 shadow-sm" noValidate>
          <label htmlFor="key" className="label">Access key</label>
          <div className="relative">
            <input id="key" className="field pr-12" type={show ? 'text' : 'password'} value={key}
              onChange={(e) => setKey(e.target.value)} autoComplete="current-password" autoFocus
              aria-invalid={!!error} aria-describedby={error ? 'key-error' : undefined} />
            <button type="button" onClick={() => setShow((s) => !s)}
              aria-label={show ? 'Hide access key' : 'Show access key'}
              className="absolute right-0 top-0 h-full w-12 grid place-items-center text-ink-soft">
              {show ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
          {error && <p id="key-error" role="alert" className="text-sm text-bad mt-2">{error}</p>}
          <button className="btn-primary w-full mt-4" disabled={!key || busy}>
            {busy && <Loader2 size={16} className="animate-spin" aria-hidden />} {busy ? 'Signing in' : 'Sign in'}
          </button>
        </form>
        <p className="text-xs text-ink-mute mt-4">Authorised school staff only. Ask the Discipline Leader for the access key.</p>
      </div>
    </div>
  );
}
