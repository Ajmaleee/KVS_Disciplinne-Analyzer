import type { Insights } from '@shared/insights';
import { prettyDate } from '@shared/periods';

const shade = (n: number, max: number) => (n === 0 ? '#EFEBE0' : `rgba(242,183,5,${(0.25 + 0.75 * (n / (max || 1))).toFixed(2)})`);

/** GitHub-style calendar: 12 weeks, Monday at the top. */
export function CalendarHeat({ cal }: { cal: Insights['calendar'] }) {
  return (
    <div className="p-4 overflow-x-auto">
      <div className="flex gap-2 min-w-max">
        <div className="grid grid-rows-7 gap-1 text-[10px] text-ink-mute pt-px" aria-hidden>{['Mon', '', 'Wed', '', 'Fri', '', 'Sun'].map((d, i) => <div key={i} className="h-5 leading-5">{d}</div>)}</div>
        <div className="grid grid-rows-7 grid-flow-col gap-1" role="img" aria-label="Calendar of entries per day">
          {cal.cells.map((c) => (
            <div key={c.date} title={c.future ? prettyDate(c.date) : `${prettyDate(c.date)}: ${c.entries} ${c.entries === 1 ? 'entry' : 'entries'}`}
              className={`h-5 w-5 rounded-sm ${c.future ? 'border border-dashed border-line' : ''}`} style={c.future ? undefined : { background: shade(c.entries, cal.max) }} />
          ))}
        </div>
      </div>
      <div className="flex items-center gap-2 text-xs text-ink-mute mt-3">From {prettyDate(cal.start)}. Fewer <span className="inline-flex gap-0.5" aria-hidden>{[0, 1, 2, 3, 4].map((k) => <i key={k} className="h-3 w-3 rounded-sm inline-block" style={{ background: shade(k, 4) }} />)}</span> more</div>
    </div>
  );
}

export function ClassHeat({ h }: { h: Insights['heatmap'] }) {
  if (!h.classes.length) return <p className="p-4 text-sm text-ink-soft">No entries in this period.</p>;
  return (
    <div className="overflow-x-auto p-4">
      <table className="text-sm border-separate border-spacing-1 min-w-max">
        <thead><tr><th className="text-left text-xs text-ink-mute font-medium pr-2">Class</th>{h.reasons.map((r) => <th key={r} className="text-xs text-ink-soft font-medium px-1 max-w-[88px] align-bottom">{r}</th>)}</tr></thead>
        <tbody>{h.classes.map((c, ri) => (
          <tr key={c}><th className="text-left font-medium pr-2 whitespace-nowrap">{c === 'Unknown' ? 'Not read' : c}</th>
            {h.cells[ri].map((n, k) => <td key={k} title={`${c === 'Unknown' ? 'Class not read' : `Class ${c}`} · ${h.reasons[k]}: ${n}`} className="h-9 min-w-[56px] text-center rounded tabular-nums" style={{ background: shade(n, h.max) }}>{n || ''}</td>)}</tr>))}</tbody>
      </table>
    </div>
  );
}
