import { useMemo, useState, type ReactNode } from 'react';
import PageHeader from '@/components/PageHeader';
import DateFilter, { filterFor, type Filter } from '@/components/DateFilter';
import AwardsPanel from '@/components/AwardsPanel';
import { AreaTrend, Bars, Donut, Grouped, Lines, Stacked } from '@/components/charts';
import { CalendarHeat, ClassHeat } from '@/components/heat';
import { Empty, ErrorNote, Section, Skeleton, TableWrap, classLabel } from '@/components/ui';
import { useFetch } from '@/hooks/useFetch';
import { fillDays, type Stats } from '@shared/analytics';
import type { Insights } from '@shared/insights';
import { addDays, pctChange, presetRange, previousMonthRange, prettyDate, prettyRange, todayIST, type Range } from '@shared/periods';

const today = todayIST();
/** Previous week's same weekdays, so a Monday is compared with last Monday, not with a whole week. */
const prevWeekSame = (): Range => ({ from: addDays(presetRange('week', today).from, -7), to: addDays(today, -7) });
const prevMonthSame = (): Range => { const pm = previousMonthRange(today), want = addDays(pm.from, +today.slice(8) - 1); return { from: pm.from, to: want < pm.to ? want : pm.to }; };
const q = (r: Range) => `/api/stats?from=${r.from}&to=${r.to}`;
const sign = (n: number) => (n > 0 ? `+${n}` : String(n));
const pct = (c: number, p: number) => { const v = pctChange(c, p); return v === null ? 'n/a (previous period had 0)' : `${v > 0 ? '+' : ''}${v}%`; };
const Block = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="mt-8 first:mt-0"><h2 className="text-lg font-semibold border-l-4 border-kvs pl-3 mb-3">{title}</h2><div className="grid lg:grid-cols-2 gap-4">{children}</div></div>
);

function Compare({ title, cur, prev, curLabel, prevLabel }: { title: string; cur: Range; prev: Range; curLabel: string; prevLabel: string }) {
  const a = useFetch<{ stats: Stats }>(q(cur)), b = useFetch<{ stats: Stats }>(q(prev));
  if ((a.loading && !a.data) || (b.loading && !b.data)) return <div className="lg:col-span-2"><Skeleton h="h-64" /></div>;
  if (a.error || b.error || !a.data || !b.data) return <div className="lg:col-span-2"><ErrorNote message={a.error || b.error || 'Could not load.'} onRetry={() => { a.reload(); b.reload(); }} /></div>;
  const c = a.data.stats, p = b.data.stats;
  const rows: [string, string | number, string | number, string][] = [
    ['Recorded entries', c.entries, p.entries, `${sign(c.entries - p.entries)} (${pct(c.entries, p.entries)})`],
    ['Unique students caught', c.uniqueStudents, p.uniqueStudents, `${sign(c.uniqueStudents - p.uniqueStudents)} (${pct(c.uniqueStudents, p.uniqueStudents)})`],
    ['Unique student-days', c.uniqueStudentDays, p.uniqueStudentDays, sign(c.uniqueStudentDays - p.uniqueStudentDays)],
    ['Possible duplicates', c.possibleDuplicates, p.possibleDuplicates, sign(c.possibleDuplicates - p.possibleDuplicates)],
    ['Most common category', c.byReason[0]?.reason ?? 'None recorded', p.byReason[0]?.reason ?? 'None recorded', ''],
  ];
  const classes = [...new Set([...c.byClass, ...p.byClass].map((x) => x.class))].sort((x, y) => (x === 'Unknown' ? 1 : y === 'Unknown' ? -1 : +x - +y));
  const n = (s: Stats, k: string) => s.byClass.find((x) => x.class === k)?.entries ?? 0;
  return (
    <Section className="lg:col-span-2" title={title} note={`${curLabel}: ${prettyRange(cur)}. ${prevLabel}: ${prettyRange(prev)}.`}>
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
  const [f, setF] = useState<Filter>(filterFor('year'));
  const [dedupe, setDedupe] = useState(false);
  const qs = `from=${f.from}&to=${f.to}${dedupe ? '&dedupe=1' : ''}`;
  const insQ = useFetch<{ insights: Insights; showAwards: boolean }>(`/api/insights?${qs}`);
  const rangeQ = useFetch<{ stats: Stats }>(`/api/stats?${qs}`);
  const trend = useFetch<{ stats: Stats }>(q({ from: addDays(today, -365), to: today }));
  const I = insQ.data?.insights, rs = rangeQ.data?.stats, ts = trend.data?.stats;

  const t = useMemo(() => {
    if (!ts) return null;
    const months = Object.keys(ts.monthlyByClass).sort(), ck = topKeys(ts.monthlyByClass);
    return {
      daily: fillDays(ts.daily, addDays(today, -59), today).map((d) => ({ ...d, label: d.date.slice(5) })),
      weekly: ts.weekly.slice(-12).map((w) => ({ ...w, label: w.weekStart.slice(5) })),
      ck, classTrend: months.map((m) => ({ month: m, ...Object.fromEntries(ck.map((k) => [k === 'Unknown' ? 'Not read' : `Class ${k}`, ts.monthlyByClass[m][k] ?? 0])) })),
    };
  }, [ts]);

  const wc = I?.weekCompare, h = I?.highlights;
  const kpis: [string, string, string?][] = h ? [
    ['Entries', String(h.entries)], ['Active days', String(h.activeDays)], ['Average per active day', String(h.avgPerActiveDay)],
    ['Busiest day', h.busiestDay ? `${h.busiestDay.entries} entries` : '–', h.busiestDay ? prettyDate(h.busiestDay.date) : undefined],
    ['Students recorded more than once', h.repeatRate === null ? '–' : `${h.repeatRate}%`, I ? `${I.histogram.repeatStudents} of ${I.histogram.students}` : undefined],
    ['Top category', I?.reasonShare[0]?.reason ?? '–', I?.reasonShare[0] ? `${I.reasonShare[0].share}% of entries` : undefined],
  ] : [];

  return (
    <>
      <PageHeader title="Analytics" description="Changes in recorded defaulter counts. A drop in recorded entries does not by itself show better uniform compliance. Current periods are shown to date." action={<DateFilter value={f} onChange={setF} />} />
      <label className="inline-flex items-center gap-2 min-h-[44px] text-sm mb-3"><input type="checkbox" className="h-5 w-5 accent-black" checked={dedupe} onChange={(e) => setDedupe(e.target.checked)} /> Exclude possible duplicates</label>
      {insQ.error && <ErrorNote message={insQ.error} onRetry={insQ.reload} />}
      {insQ.loading && !I ? <Skeleton h="h-96" /> : I && wc && (
        <>
          <div className="panel grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 divide-x divide-y lg:divide-y-0 divide-line mb-1">
            {kpis.map(([k, v, sub]) => <div key={k} className="px-4 py-3"><div className="text-xs text-ink-soft">{k}</div><div className="text-lg font-semibold mt-1 leading-tight">{v}</div>{sub && <div className="text-xs text-ink-mute mt-0.5">{sub}</div>}</div>)}
          </div>
          <p className="text-xs text-ink-mute mb-6">For {prettyRange(f)}. Week-based sections always follow the current calendar week.</p>

          {insQ.data?.showAwards && <Block title="Weekly awards"><AwardsPanel awards={I.awards} history /></Block>}

          <Block title="This week vs last week">
            <Section title="By day of the week" note={`${wc.totals.current} so far vs ${wc.totals.previousSamePoint} at the same point last week (${sign(wc.totals.diffSamePoint)}). Last full week: ${wc.totals.previousFull}.`}><Grouped data={wc.byWeekday} x="day" /></Section>
            <Section title="By category"><Grouped horizontal height={Math.max(220, Math.min(wc.reasons.length, 8) * 52)} data={wc.reasons.slice(0, 8)} x="key" /></Section>
            <Section title="By class" className="lg:col-span-2"><Grouped data={wc.classes.map((c) => ({ ...c, key: c.key === 'Unknown' ? 'Not read' : c.key }))} x="key" /></Section>
            <Compare title="Weekly comparison" cur={presetRange('week', today)} prev={prevWeekSame()} curLabel="This week (to date)" prevLabel="Previous week (same days)" />
          </Block>

          <Block title="Categories">
            <Section title="Category mix">{I.reasonShare.length ? <Donut data={I.reasonShare} /> : <Empty title="No entries in this period" />}</Section>
            <Section title="Category trend, last 12 weeks" note="The five most common categories."><Lines byCategory data={I.weeklyReasons.rows} x="week" series={I.weeklyReasons.reasons} /></Section>
            <Section title="Class by category" className="lg:col-span-2" note="Darker cells mean more entries."><ClassHeat h={I.heatmap} /></Section>
            <Section title="Category mix by class group">{I.bands.rows.length ? <Stacked data={I.bands.rows} x="band" keys={I.bands.reasons} /> : <Empty title="No entries in this period" />}</Section>
            <Section title="Entries by section">{I.sections.length ? <Bars data={I.sections} x="section" /> : <Empty title="No entries in this period" />}</Section>
          </Block>

          <Block title="Students">
            <Section title="Most entries in the period">{rs?.topStudents.length ? <Bars horizontal height={Math.max(180, rs.topStudents.length * 34)} data={rs.topStudents.map((x) => ({ label: `${x.name} (${classLabel(x.class, x.section)})`, entries: x.entries }))} x="label" /> : <Empty title="No identified students" />}</Section>
            <Section title="Caught in the most different weeks" note="Repeat recording over time, not just in one bad week.">{I.topByWeeks.length ? <Bars horizontal height={Math.max(180, I.topByWeeks.length * 34)} data={I.topByWeeks.map((x) => ({ label: `${x.name} (${classLabel(x.class, x.section)})`, weeks: x.weeks }))} x="label" y="weeks" /> : <Empty title="No identified students" />}</Section>
            <Section title="How often students were recorded" note="Number of students by how many times they were recorded.">{I.histogram.students ? <Bars data={I.histogram.buckets} x="bucket" y="students" /> : <Empty title="No identified students" />}</Section>
            <Section title="New vs returning students per week" note="New = recorded for the first time that week."><Stacked data={I.newVsReturning} x="week" keys={['newStudents', 'returning']} colors={{ newStudents: '#F2B705', returning: '#23272B' }} labels={{ newStudents: 'First recorded', returning: 'Recorded before' }} /></Section>
          </Block>

          <Block title="Time patterns">
            <Section title="Calendar, last 12 weeks" className="lg:col-span-2"><CalendarHeat cal={I.calendar} /></Section>
            <Section title="Busiest days of the week">{h && h.entries ? <Bars data={I.weekday} x="day" /> : <Empty title="No entries in this period" />}</Section>
            <Section title="Running total by week">{I.cumulative.length ? <AreaTrend data={I.cumulative} x="week" y="total" /> : <Empty title="No entries in this period" />}</Section>
            <Section title="Data quality by week" className="lg:col-span-2" note="How many entries the AI was unsure about or that look like repeats."><Stacked data={I.quality} x="week" keys={['clean', 'uncertain', 'duplicates']} colors={{ clean: '#5B8A8A', uncertain: '#F2B705', duplicates: '#A4533B' }} labels={{ clean: 'Clear', uncertain: 'Uncertain', duplicates: 'Possible duplicate' }} /></Section>
          </Block>
        </>
      )}

      <div className="mt-8"><h2 className="text-lg font-semibold border-l-4 border-kvs pl-3 mb-3">Monthly comparison and long-term trends</h2>
        <div className="grid lg:grid-cols-2 gap-4">
          <Compare title="Monthly comparison" cur={presetRange('month', today)} prev={prevMonthSame()} curLabel="This month (to date)" prevLabel="Previous month (same days)" />
          {trend.error && <ErrorNote message={trend.error} onRetry={trend.reload} />}
          {trend.loading && !ts ? <div className="lg:col-span-2"><Skeleton h="h-72" /></div> : ts && t && (ts.entries === 0 ? <div className="lg:col-span-2"><Empty title="No records in the last 12 months" hint="Trends appear after the first upload." /></div> : (
            <>
              <Section title="Daily entries, last 60 days"><Bars data={t.daily} x="label" /></Section>
              <Section title="Weekly entries, last 12 weeks" note="Week starting (Monday)"><Bars data={t.weekly} x="label" /></Section>
              <Section title="Monthly entries, last 12 months"><Bars data={ts.monthly} x="month" /></Section>
              <Section title="Class trend by month" note="The five classes with the most entries."><Lines data={t.classTrend} x="month" series={t.ck.map((k) => (k === 'Unknown' ? 'Not read' : `Class ${k}`))} /></Section>
            </>
          ))}
        </div>
      </div>
    </>
  );
}
