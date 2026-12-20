import { useMemo } from 'react';
import PageHeader from '@/components/PageHeader';
import { Bars, Lines } from '@/components/charts';
import { Empty, ErrorNote, Section, Skeleton, TableWrap } from '@/components/ui';
import { useFetch } from '@/hooks/useFetch';
import { fillDays, type Stats } from '@shared/analytics';
import { addDays, pctChange, presetRange, previousMonthRange, previousWeekRange, prettyDate, prettyRange, todayIST, type Range } from '@shared/periods';

const today = todayIST();
const q = (r: Range) => `/api/stats?from=${r.from}&to=${r.to}`;
const sign = (n: number) => (n > 0 ? `+${n}` : String(n));
const pct = (c: number, p: number) => { const v = pctChange(c, p); return v === null ? 'n/a (previous period had 0)' : `${v > 0 ? '+' : ''}${v}%`; };

function Compare({ title, cur, prev, curLabel, prevLabel }: { title: string; cur: Range; prev: Range; curLabel: string; prevLabel: string }) {
  const a = useFetch<{ stats: Stats }>(q(cur)), b = useFetch<{ stats: Stats }>(q(prev));
  if ((a.loading && !a.data) || (b.loading && !b.data)) return <Skeleton h="h-64" />;
  if (a.error || b.error || !a.data || !b.data) return <ErrorNote message={a.error || b.error || 'Could not load.'} onRetry={() => { a.reload(); b.reload(); }} />;
  const c = a.data.stats, p = b.data.stats;
  const rows: [string, string | number, string | number, string][] = [
    ['Recorded entries', c.entries, p.entries, `${sign(c.entries - p.entries)} (${pct(c.entries, p.entries)})`],
    ['Unique students caught', c.uniqueStudents, p.uniqueStudents, `${sign(c.uniqueStudents - p.uniqueStudents)} (${pct(c.uniqueStudents, p.uniqueStudents)})`],
    ['Unique student-days', c.uniqueStudentDays, p.uniqueStudentDays, sign(c.uniqueStudentDays - p.uniqueStudentDays)],
    ['Possible duplicates', c.possibleDuplicates, p.possibleDuplicates, sign(c.possibleDuplicates - p.possibleDuplicates)],
    ['Most common reason', c.byReason[0]?.reason ?? 'None recorded', p.byReason[0]?.reason ?? 'None recorded', ''],
  ];
  const classes = [...new Set([...c.byClass, ...p.byClass].map((x) => x.class))].sort((x, y) => (x === 'Unknown' ? 1 : y === 'Unknown' ? -1 : +x - +y));
  const n = (s: Stats, k: string) => s.byClass.find((x) => x.class === k)?.entries ?? 0;
  return (
    <Section title={title} note={`${curLabel}: ${prettyRange(cur)}. ${prevLabel}: ${prettyRange(prev)}.`}>
      <TableWrap><thead><tr>{['Measure', curLabel, prevLabel, 'Change'].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
        <tbody>{rows.map(([k, x, y, d]) => <tr key={k}><td className="td">{k}</td><td className="td font-semibold tabular-nums">{x}</td><td className="td tabular-nums">{y}</td><td className="td">{d}</td></tr>)}</tbody></TableWrap>
      {classes.length > 0 && (
        <TableWrap><thead><tr>{['Class', curLabel, prevLabel, 'Change'].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
          <tbody>{classes.map((k) => <tr key={k}><td className="td">{k === 'Unknown' ? 'Not read' : `Class ${k}`}</td><td className="td tabular-nums font-semibold">{n(c, k)}</td><td className="td tabular-nums">{n(p, k)}</td><td className="td">{sign(n(c, k) - n(p, k))}</td></tr>)}</tbody></TableWrap>
      )}
    </Section>
  );
}

const topKeys = (m: Record<string, Record<string, number>>, k = 5) => {
  const t = new Map<string, number>();
  Object.values(m).forEach((o) => Object.entries(o).forEach(([key, v]) => t.set(key, (t.get(key) ?? 0) + v)));
  return [...t.entries()].sort((a, b) => b[1] - a[1]).slice(0, k).map(([key]) => key);
};

export default function Analytics() {
  const trend = useFetch<{ stats: Stats }>(q({ from: addDays(today, -365), to: today }));
  const s = trend.data?.stats;
  const series = useMemo(() => {
    if (!s) return null;
    const months = Object.keys(s.monthlyByClass).sort();
    const classKeys = topKeys(s.monthlyByClass), reasonKeys = topKeys(s.monthlyByReason);
    return {
      daily: fillDays(s.daily, addDays(today, -59), today).map((d) => ({ ...d, label: d.date.slice(5) })),
      weekly: s.weekly.slice(-12).map((w) => ({ ...w, label: w.weekStart.slice(5) })),
      classKeys, reasonKeys,
      classTrend: months.map((m) => ({ month: m, ...Object.fromEntries(classKeys.map((k) => [k === 'Unknown' ? 'Not read' : `Class ${k}`, s.monthlyByClass[m][k] ?? 0])) })),
      reasonTrend: months.map((m) => ({ month: m, ...Object.fromEntries(reasonKeys.map((k) => [k, s.monthlyByReason[m][k] ?? 0])) })),
    };
  }, [s]);

  return (
    <>
      <PageHeader title="Analytics" description="Changes in recorded defaulter counts. A drop in recorded entries does not by itself show better uniform compliance, and the current period is shown to date." />
      <div className="grid gap-4">
        <Compare title="Weekly comparison" cur={presetRange('week', today)} prev={previousWeekRange(today)} curLabel="This week (to date)" prevLabel="Previous week" />
        <Compare title="Monthly comparison" cur={presetRange('month', today)} prev={previousMonthRange(today)} curLabel="This month (to date)" prevLabel="Previous month" />
        {trend.error && <ErrorNote message={trend.error} onRetry={trend.reload} />}
        {trend.loading && !s ? <Skeleton h="h-72" /> : s && series && (s.entries === 0 ? <Empty title="No records in the last 12 months" hint="Trends appear after the first upload." /> : (
          <div className="grid lg:grid-cols-2 gap-4">
            <Section title="Daily entries, last 60 days"><Bars data={series.daily} x="label" /></Section>
            <Section title="Weekly entries, last 12 weeks" note="Week starting (Monday)"><Bars data={series.weekly} x="label" /></Section>
            <Section title="Monthly entries, last 12 months"><Bars data={s.monthly} x="month" /></Section>
            <Section title="Class trend by month" note="The five classes with the most entries."><Lines data={series.classTrend} x="month" series={series.classKeys.map((k) => (k === 'Unknown' ? 'Not read' : `Class ${k}`))} /></Section>
            <Section title="Reason trend by month" className="lg:col-span-2" note={`The five most common reasons. Window starts ${prettyDate(addDays(today, -365))}.`}><Lines data={series.reasonTrend} x="month" series={series.reasonKeys} /></Section>
          </div>
        ))}
      </div>
    </>
  );
}
