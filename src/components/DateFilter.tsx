import { presetRange, todayIST, type Preset, type Range } from '@shared/periods';

export interface Filter { preset: Preset; from: string; to: string }
const OPTS: [Preset, string][] = [['today', 'Today'], ['week', 'This week'], ['month', 'This month'], ['year', 'This year'], ['all', 'All time'], ['custom', 'Custom']];

export const filterFor = (p: Exclude<Preset, 'custom'>): Filter => ({ preset: p, ...presetRange(p, todayIST()) });

export default function DateFilter({ value, onChange }: { value: Filter; onChange: (f: Filter) => void }) {
  const today = todayIST();
  return (
    <div>
      <div role="group" aria-label="Date range" className="inline-flex flex-wrap border border-line-strong rounded bg-paper overflow-hidden">
        {OPTS.map(([p, label]) => (
          <button key={p} aria-pressed={value.preset === p}
            onClick={() => onChange(p === 'custom' ? { ...value, preset: 'custom' } : filterFor(p))}
            className={`min-h-[44px] px-3 text-sm border-r border-line last:border-r-0 ${value.preset === p ? 'bg-kvs-soft font-semibold' : 'hover:bg-paper-warm'}`}>{label}</button>
        ))}
      </div>
      {value.preset === 'custom' && (
        <div className="flex flex-wrap items-center gap-2 mt-2">
          <label className="text-sm">From <input type="date" className="field !w-auto" max={value.to} value={value.from} onChange={(e) => e.target.value && onChange({ ...value, from: e.target.value })} /></label>
          <label className="text-sm">To <input type="date" className="field !w-auto" min={value.from} max={today} value={value.to} onChange={(e) => e.target.value && onChange({ ...value, to: e.target.value })} /></label>
        </div>
      )}
    </div>
  );
}
export type { Range };
