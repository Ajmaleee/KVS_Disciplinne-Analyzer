import type { ReactNode } from 'react';
import { AlertCircle, Loader2 } from 'lucide-react';

export const Skeleton = ({ h = 'h-40' }: { h?: string }) => <div className={`${h} rounded bg-line/60 animate-pulse`} aria-hidden />;

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="panel border-bad/40 p-4 flex items-start gap-3 text-sm">
      <AlertCircle size={18} className="text-bad shrink-0 mt-0.5" aria-hidden />
      <div className="flex-1">{message}</div>
      {onRetry && <button className="btn-secondary !min-h-[36px]" onClick={onRetry}>Try again</button>}
    </div>
  );
}
export const Empty = ({ title, hint }: { title: string; hint?: string }) => (
  <div className="p-8 text-center"><p className="text-sm font-medium">{title}</p>{hint && <p className="text-sm text-ink-soft mt-1">{hint}</p>}</div>
);
export const Spinner = () => <Loader2 size={16} className="animate-spin" aria-hidden />;

export function Section({ title, note, children, className = '' }: { title: string; note?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`panel min-w-0 ${className}`}>
      <div className="px-4 pt-4 pb-2 border-b border-line"><h2 className="text-base font-semibold">{title}</h2>{note && <p className="text-xs text-ink-mute mt-0.5">{note}</p>}</div>
      <div>{children}</div>
    </section>
  );
}
const TONES: Record<string, string> = { completed: 'bg-green-50 text-ok border-green-200', sent: 'bg-green-50 text-ok border-green-200', partial: 'bg-kvs-soft text-warn border-kvs', sending: 'bg-kvs-soft text-warn border-kvs', processing: 'bg-kvs-soft text-warn border-kvs', failed: 'bg-red-50 text-bad border-red-200', pending: 'bg-paper-warm text-ink-soft border-line' };
export const Badge = ({ kind, children }: { kind: string; children?: ReactNode }) => (
  <span className={`inline-block rounded border px-2 py-0.5 text-xs font-medium ${TONES[kind] ?? 'bg-paper-warm text-ink-soft border-line'}`}>{children ?? kind}</span>
);
export const Flag = ({ children, tone = 'warn' }: { children: ReactNode; tone?: 'warn' | 'bad' }) => (
  <span className={`inline-block rounded px-1.5 py-0.5 text-xs border ${tone === 'bad' ? 'bg-red-50 text-bad border-red-200' : 'bg-kvs-soft text-warn border-kvs'}`}>{children}</span>
);
export const TableWrap = ({ children }: { children: ReactNode }) => <div className="overflow-x-auto"><table className="w-full min-w-[520px]">{children}</table></div>;
export const classLabel = (c?: unknown, s?: unknown) => (c ? `${c}${s ?? ''}` : 'Not read');
