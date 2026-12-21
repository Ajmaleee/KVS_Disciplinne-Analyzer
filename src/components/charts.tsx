import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { categoryColor } from '@shared/colors';

const AX = { fontSize: 12, fill: '#6B7280' };
const GRID = '#E6E2D8';
export const PALETTE = ['#23272B', '#F2B705', '#6B7280', '#B88A00', '#9CA3AF', '#4A5057'];

export function Bars({ data, x, y = 'entries', height = 220, horizontal = false, byCategory = false }: { data: Record<string, unknown>[]; x: string; y?: string; height?: number; horizontal?: boolean; byCategory?: boolean }) {
  return (
    <div style={{ height }} className="px-2 py-3" role="img" aria-label="Bar chart">
      <ResponsiveContainer>
        <BarChart data={data} layout={horizontal ? 'vertical' : 'horizontal'} margin={{ left: horizontal ? 60 : 0, right: 12 }}>
          <CartesianGrid stroke={GRID} vertical={horizontal} horizontal={!horizontal} />
          {horizontal ? (<><XAxis type="number" tick={AX} allowDecimals={false} /><YAxis type="category" dataKey={x} tick={AX} width={110} /></>)
            : (<><XAxis dataKey={x} tick={AX} interval="preserveStartEnd" /><YAxis tick={AX} allowDecimals={false} width={32} /></>)}
          <Tooltip cursor={{ fill: '#FFF4CC' }} />
          <Bar dataKey={y} fill="#F2B705" stroke={byCategory ? undefined : "#B88A00"} radius={[2, 2, 0, 0]} isAnimationActive={false}>{byCategory && data.map((d, i) => <Cell key={i} fill={categoryColor(String(d[x]))} />)}</Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
export function Lines({ data, x, series, height = 240, byCategory = false }: { data: Record<string, unknown>[]; x: string; series: string[]; height?: number; byCategory?: boolean }) {
  return (
    <div style={{ height }} className="px-2 py-3" role="img" aria-label="Line chart">
      <ResponsiveContainer>
        <LineChart data={data} margin={{ right: 12 }}>
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey={x} tick={AX} interval="preserveStartEnd" /><YAxis tick={AX} allowDecimals={false} width={32} />
          <Tooltip />{series.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
          {series.map((s, i) => <Line key={s} type="monotone" dataKey={s} stroke={byCategory ? categoryColor(s) : PALETTE[i % PALETTE.length]} strokeWidth={2} dot={false} isAnimationActive={false} />)}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function Donut({ data }: { data: { reason: string; entries: number; share: number }[] }) {
  const total = data.reduce((n, d) => n + d.entries, 0);
  return (
    <div className="flex flex-wrap items-center gap-5 p-4">
      <div className="relative shrink-0" style={{ width: 190, height: 190 }} role="img" aria-label="Share of entries by category">
        <ResponsiveContainer><PieChart><Pie data={data} dataKey="entries" nameKey="reason" innerRadius={56} outerRadius={90} paddingAngle={1} stroke="#fff" isAnimationActive={false}>
          {data.map((d) => <Cell key={d.reason} fill={categoryColor(d.reason)} />)}</Pie><Tooltip /></PieChart></ResponsiveContainer>
        <div className="absolute inset-0 grid place-items-center pointer-events-none text-center"><div><div className="text-xl font-semibold leading-none">{total}</div><div className="text-xs text-ink-mute mt-1">entries</div></div></div>
      </div>
      <ul className="flex-1 min-w-[180px] text-sm space-y-1.5">
        {data.slice(0, 10).map((d) => (
          <li key={d.reason} className="flex items-center gap-2"><span className="h-3 w-3 rounded-sm shrink-0" style={{ background: categoryColor(d.reason) }} aria-hidden />
            <span className="flex-1">{d.reason}</span><b className="tabular-nums">{d.entries}</b><span className="w-12 text-right text-ink-mute tabular-nums">{d.share}%</span></li>))}
      </ul>
    </div>
  );
}

export function Grouped({ data, x, height = 240, horizontal = false, aLabel = 'This week', bLabel = 'Last week' }: { data: readonly { current: number; previous: number }[]; x: string; height?: number; horizontal?: boolean; aLabel?: string; bLabel?: string }) {
  return (
    <div style={{ height }} className="px-2 py-3" role="img" aria-label={`${aLabel} compared with ${bLabel}`}>
      <ResponsiveContainer>
        <BarChart data={data as unknown as Record<string, unknown>[]} layout={horizontal ? 'vertical' : 'horizontal'} margin={{ left: horizontal ? 60 : 0, right: 12 }}>
          <CartesianGrid stroke={GRID} vertical={horizontal} horizontal={!horizontal} />
          {horizontal ? (<><XAxis type="number" tick={AX} allowDecimals={false} /><YAxis type="category" dataKey={x} tick={AX} width={110} /></>) : (<><XAxis dataKey={x} tick={AX} /><YAxis tick={AX} allowDecimals={false} width={32} /></>)}
          <Tooltip cursor={{ fill: '#FFF4CC' }} /><Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="previous" name={bLabel} fill="#CFC9BA" radius={[2, 2, 0, 0]} isAnimationActive={false} />
          <Bar dataKey="current" name={aLabel} fill="#F2B705" stroke="#B88A00" radius={[2, 2, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function Stacked({ data, x, keys, colors, labels, height = 240 }: { data: Record<string, unknown>[]; x: string; keys: string[]; colors?: Record<string, string>; labels?: Record<string, string>; height?: number }) {
  return (
    <div style={{ height }} className="px-2 py-3" role="img" aria-label="Stacked bar chart">
      <ResponsiveContainer>
        <BarChart data={data} margin={{ right: 12 }}>
          <CartesianGrid stroke={GRID} vertical={false} /><XAxis dataKey={x} tick={AX} interval="preserveStartEnd" /><YAxis tick={AX} allowDecimals={false} width={32} />
          <Tooltip cursor={{ fill: '#FFF4CC' }} /><Legend wrapperStyle={{ fontSize: 12 }} />
          {keys.map((k) => <Bar key={k} dataKey={k} name={labels?.[k] ?? k} stackId="s" fill={colors?.[k] ?? categoryColor(k)} isAnimationActive={false} />)}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function AreaTrend({ data, x, y, height = 220 }: { data: Record<string, unknown>[]; x: string; y: string; height?: number }) {
  return (
    <div style={{ height }} className="px-2 py-3" role="img" aria-label="Cumulative entries over time">
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ right: 12 }}>
          <CartesianGrid stroke={GRID} vertical={false} /><XAxis dataKey={x} tick={AX} interval="preserveStartEnd" /><YAxis tick={AX} allowDecimals={false} width={36} /><Tooltip />
          <Area type="monotone" dataKey={y} stroke="#23272B" strokeWidth={2} fill="#FFF4CC" isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
