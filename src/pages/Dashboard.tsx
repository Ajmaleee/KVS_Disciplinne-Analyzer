import { useState } from 'react';
import { Link } from 'react-router-dom';
import PageHeader from '@/components/PageHeader';
import DateFilter, { filterFor, type Filter } from '@/components/DateFilter';
import AwardsPanel from '@/components/AwardsPanel';
import { Bars, Donut, Grouped } from '@/components/charts';
import { Empty, ErrorNote, Flag, Section, Skeleton, TableWrap, classLabel } from '@/components/ui';
import { useFetch } from '@/hooks/useFetch';
import { fillDays, type Stats } from '@shared/analytics';
import type { Insights } from '@shared/insights';
import { prettyDate, prettyRange } from '@shared/periods';

interface Resp {
  stats: Stats; range: { from: string; to: string };
  totals: { today: number; week: number; month: number; allTime: number; uniqueStudents: number; possibleDuplicates: number };
  recent: { studentName: string | null; class: string | null; section: string | null; reason: string | null; caughtDate: string; duplicateStatus: string; uncertain: boolean; studentId: string | null }[];
  reportAlert: { from: string; to: string; error: string } | null;
}
const sign = (n: number) => (n > 0 ? `+${n}` : String(n));

export default function Dashboard() {
  const [f, setF] = useState<Filter>(filterFor('month'));
  const [dedupe, setDedupe] = useState(false);
  const q = `from=${f.from}&to=${f.to}${dedupe ? '&dedupe=1' : ''}`;
  const { data, error, loading, reload } = useFetch<Resp>(`/api/stats?${q}`);
  const ins = useFetch<{ insights: Insights; showAwards: boolean }>(`/api/insights?${q}`);
  const I = ins.data?.insights;
  const s = data?.stats, t = data?.totals;
  const classes = s ? Array.from({ length: 12 }, (_, i) => ({ class: String(i + 1), entries: s.byClass.find((c) => c.class === String(i + 1))?.entries ?? 0 })) : [];
  const days = s ? fillDays(s.daily, f.from < s.daily[0]?.date ? s.daily[0].date : f.from, f.to, 120).map((d) => ({ ...d, label: d.date.slice(5) })) : [];
  const wc = I?.weekCompare;
  const topStudents = s?.topStudents.map((x) => ({ label: `${x.name} (${classLabel(x.class, x.section)})`, entries: x.entries })) ?? [];

  return (
    <>
      <PageHeader title="Dashboard" description="Counts come only from students recorded as defaulters. They do not measure overall uniform compliance." action={<DateFilter value={f} onChange={setF} />} />
      {data?.reportAlert && (
        <div role="alert" className="panel border-bad/40 p-3 mb-4 text-sm flex flex-wrap items-center gap-3">
          <Flag tone="bad">Report not delivered</Flag> The weekly report for {prettyRange(data.reportAlert)} failed: {data.reportAlert.error}
          <Link to="/reports" className="underline ml-auto">Open Reports to retry</Link>
        </div>
      )}
      {error && <ErrorNote message={error} onRetry={reload} />}

      <div className="panel grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 divide-x divide-y lg:divide-y-0 divide-line mb-2">
        {[['Today', t?.today], ['This week', t?.week], ['This month', t?.month], ['All-time entries', t?.allTime], ['Unique students caught', t?.uniqueStudents], ['Possible duplicates', t?.possibleDuplicates]].map(([label, v]) => (
          <div key={label as string} className="px-4 py-3">
            <div className="text-xs text-ink-soft">{label}</div>
            <div className="text-2xl font-semibold mt-1 tabular-nums">{loading && !data ? <span className="inline-block w-10 h-6 bg-line/60 animate-pulse rounded" /> : (v ?? 0).toLocaleString('en-IN')}</div>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-ink-soft mb-6">
        <span>Selected period: {prettyRange(f)}{s ? ` · ${s.entries} entries · ${s.uniqueStudents} students · ${s.uniqueStudentDays} student-days · ${s.possibleDuplicates} possible duplicates` : ''}</span>
        <label className="inline-flex items-center gap-2 min-h-[44px]"><input type="checkbox" className="h-5 w-5 accent-black" checked={dedupe} onChange={(e) => setDedupe(e.target.checked)} /> Exclude possible duplicates{s && dedupe ? ` (${s.rawEntries} raw)` : ''}</label>
      </div>

      {ins.error && <div className="mb-4"><ErrorNote message={ins.error} onRetry={ins.reload} /></div>}
      <div className="grid lg:grid-cols-2 gap-4">
        {I && ins.data?.showAwards && <AwardsPanel awards={I.awards} />}

        {I && wc && (
          <>
            <Section title="This week vs last week" note={`${wc.totals.current} entries so far vs ${wc.totals.previousSamePoint} at the same point last week (${sign(wc.totals.diffSamePoint)}${wc.totals.pctSamePoint === null ? ', no percentage: last week had 0' : `, ${wc.totals.pctSamePoint > 0 ? '+' : ''}${wc.totals.pctSamePoint}%`}). Last full week: ${wc.totals.previousFull}.`}>
              <Grouped data={wc.byWeekday} x="day" />
            </Section>
            <Section title="Categories: this week vs last week" note="Bars show the entries in each category.">
              {wc.reasons.length ? <Grouped horizontal height={Math.max(220, Math.min(wc.reasons.length, 8) * 52)} data={wc.reasons.slice(0, 8)} x="key" /> : <Empty title="No entries this week or last week" />}
            </Section>
          </>
        )}
        {ins.loading && !I && <><Skeleton h="h-64" /><Skeleton h="h-64" /></>}

        {loading && !data ? <div className="lg:col-span-2"><Skeleton h="h-72" /></div> : s && (
          <>
            <Section title="Entries per day" note="Days with no records show as zero.">{s.entries ? <Bars data={days} x="label" /> : <Empty title="No entries in this period" hint="Upload a defaulter list to see data here." />}</Section>
            <Section title="Entries by class" note="Raw counts, not a share of each class.">{s.entries ? <Bars data={classes} x="class" /> : <Empty title="No entries in this period" />}</Section>

            <Section title="Category mix" note={s.byReason.length ? `Top category: ${s.byReason[0].reason}.` : undefined}>
              {I && I.reasonShare.length ? <Donut data={I.reasonShare} /> : <Empty title="No entries in this period" />}
            </Section>
            <Section title="Entries per category" note={s.byReason.length ? `Most common: ${s.byReason[0].reason}. Least common: ${s.byReason[s.byReason.length - 1].reason}.` : undefined}>
              {s.byReason.length ? <Bars byCategory horizontal height={Math.max(180, s.byReason.length * 34)} data={s.byReason.slice(0, 10)} x="reason" /> : <Empty title="No entries in this period" />}
            </Section>

            <Section title="Top caught students" note={`Entries in ${prettyRange(f)}`}>
              {topStudents.length ? <Bars horizontal height={Math.max(180, topStudents.length * 34)} data={topStudents} x="label" /> : <Empty title="No identified students in this period" />}
            </Section>
            <Section title="Busiest days of the week" note="Total entries by weekday in the selected period.">
              {I && s.entries ? <Bars data={I.weekday} x="day" /> : <Empty title="No entries in this period" />}
            </Section>

            <Section title="Most frequently caught students" className="lg:col-span-2" note={`Entries in ${prettyRange(f)}`}>
              {s.topStudents.length ? (
                <TableWrap><thead><tr>{['Student', 'Class', 'Entries', 'Most common reason', 'Last recorded'].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
                  <tbody>{s.topStudents.map((x) => (
                    <tr key={x.studentId} className="hover:bg-paper-warm"><td className="td"><Link className="underline font-medium" to={`/students/${x.studentId}`}>{x.name}</Link></td>
                      <td className="td">{classLabel(x.class, x.section)}</td><td className="td tabular-nums font-semibold">{x.entries}</td><td className="td">{x.topReason}</td><td className="td whitespace-nowrap">{prettyDate(x.lastDate)}</td></tr>))}</tbody></TableWrap>
              ) : <Empty title="No identified students in this period" />}
            </Section>

            <Section title="Recent records" className="lg:col-span-2" note="Latest entries across all dates.">
              {data?.recent.length ? (
                <>
                  <TableWrap><thead><tr>{['Student', 'Class', 'Reason', 'Date', ''].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
                    <tbody>{data.recent.map((r, i) => (
                      <tr key={i}><td className="td">{r.studentId ? <Link className="underline" to={`/students/${r.studentId}`}>{r.studentName}</Link> : <span className="text-ink-mute">Name not read</span>}</td>
                        <td className="td">{classLabel(r.class, r.section)}</td><td className="td">{r.reason ?? 'Not read'}</td><td className="td whitespace-nowrap">{prettyDate(r.caughtDate)}</td>
                        <td className="td space-x-1">{r.duplicateStatus === 'possible_duplicate' && <Flag>Possible duplicate</Flag>}{r.uncertain && <Flag>Uncertain</Flag>}</td></tr>))}</tbody></TableWrap>
                  <div className="p-3 text-sm"><Link to="/students" className="underline">View all students and their history</Link> · <Link to="/analytics" className="underline">More analytics</Link></div>
                </>
              ) : <Empty title="No records yet" hint="Go to Upload Records and add your first defaulter list." />}
            </Section>
          </>
        )}
      </div>
    </>
  );
}
