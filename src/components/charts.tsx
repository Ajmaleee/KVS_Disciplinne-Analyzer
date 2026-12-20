import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from 'recharts';

const AX = { fontSize: 12, fill: '#6B7280' };
const GRID = '#E6E2D8';
export const PALETTE = ['#23272B', '#F2B705', '#6B7280', '#B88A00', '#9CA3AF', '#4A5057'];

export function Bars({ data, x, y = 'entries', height = 220, horizontal = false }: { data: Record<string, unknown>[]; x: string; y?: string; height?: number; horizontal?: boolean }) {
  return (
    <div style={{ height }} className="px-2 py-3" role="img" aria-label="Bar chart">
      <ResponsiveContainer>
        <BarChart data={data} layout={horizontal ? 'vertical' : 'horizontal'} margin={{ left: horizontal ? 60 : 0, right: 12 }}>
          <CartesianGrid stroke={GRID} vertical={horizontal} horizontal={!horizontal} />
          {horizontal ? (<><XAxis type="number" tick={AX} allowDecimals={false} /><YAxis type="category" dataKey={x} tick={AX} width={110} /></>)
            : (<><XAxis dataKey={x} tick={AX} interval="preserveStartEnd" /><YAxis tick={AX} allowDecimals={false} width={32} /></>)}
          <Tooltip cursor={{ fill: '#FFF4CC' }} />
          <Bar dataKey={y} fill="#F2B705" stroke="#B88A00" radius={[2, 2, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
export function Lines({ data, x, series, height = 240 }: { data: Record<string, unknown>[]; x: string; series: string[]; height?: number }) {
  return (
    <div style={{ height }} className="px-2 py-3" role="img" aria-label="Line chart">
      <ResponsiveContainer>
        <LineChart data={data} margin={{ right: 12 }}>
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey={x} tick={AX} interval="preserveStartEnd" /><YAxis tick={AX} allowDecimals={false} width={32} />
          <Tooltip />{series.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
          {series.map((s, i) => <Line key={s} type="monotone" dataKey={s} stroke={PALETTE[i % PALETTE.length]} strokeWidth={2} dot={false} isAnimationActive={false} />)}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
