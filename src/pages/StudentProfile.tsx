import { Link, useParams } from 'react-router-dom';
import PageHeader from '@/components/PageHeader';
import { Bars } from '@/components/charts';
import { ErrorNote, Flag, Section, Skeleton, TableWrap, classLabel } from '@/components/ui';
import { useFetch } from '@/hooks/useFetch';
import { prettyDate } from '@shared/periods';

interface R { recordId: string; caughtDate: string; reason: string | null; originalReason: string | null; duplicateStatus: string; uncertain: boolean; batchId: string }
export default function StudentProfile() {
  const { id } = useParams();
  const { data, error, loading, reload } = useFetch<{ student: Record<string, string | number | null>; records: R[] }>(`/api/students/${id}`);
  if (loading && !data) return <Skeleton h="h-72" />;
  if (error || !data) return <ErrorNote message={error || 'Student not found.'} onRetry={reload} />;
  const { student: s, records } = data;
  const counts = new Map<string, number>(), months = new Map<string, number>();
  records.forEach((r) => { const k = r.reason ?? 'Not read'; counts.set(k, (counts.get(k) ?? 0) + 1); const m = r.caughtDate.slice(0, 7); months.set(m, (months.get(m) ?? 0) + 1); });
  const reasons = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  const freq = [...months.entries()].sort().map(([month, entries]) => ({ month, entries }));
  const stat = (k: string, v: string | number) => <div className="px-4 py-3"><div className="text-xs text-ink-soft">{k}</div><div className="font-semibold mt-1">{v}</div></div>;
  return (
    <>
      <PageHeader title={String(s.name)} description={`Class ${classLabel(s.class, s.section)}`} action={<Link to="/students" className="btn-secondary">All students</Link>} />
      <div className="panel grid grid-cols-2 lg:grid-cols-4 divide-x divide-line mb-4">
        {stat('Total entries', Number(s.totalRecordedIncidents))}{stat('First recorded', prettyDate(String(s.firstRecordedAt)))}{stat('Last recorded', prettyDate(String(s.lastRecordedAt)))}{stat('Most common reason', reasons[0]?.[0] ?? 'None')}
      </div>
      <div className="grid lg:grid-cols-2 gap-4">
        <Section title="Entries by month">{freq.length ? <Bars data={freq} x="month" height={200} /> : <p className="p-4 text-sm text-ink-soft">No entries.</p>}</Section>
        <Section title="Reasons"><ul className="divide-y divide-line">{reasons.map(([r, n]) => <li key={r} className="flex justify-between px-4 py-3 text-sm"><span>{r}</span><b className="tabular-nums">{n}</b></li>)}</ul></Section>
        <Section title="Full history" className="lg:col-span-2" note="Records are permanent and cannot be edited here.">
          <TableWrap><thead><tr>{['Date', 'Reason', 'As written', ''].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
            <tbody>{records.map((r) => (
              <tr key={r.recordId}><td className="td whitespace-nowrap">{prettyDate(r.caughtDate)}</td><td className="td">{r.reason ?? 'Not read'}</td><td className="td text-ink-soft">{r.originalReason ?? ''}</td>
                <td className="td space-x-1">{r.duplicateStatus === 'possible_duplicate' && <Flag>Possible duplicate</Flag>}{r.uncertain && <Flag>Uncertain</Flag>}<Link to={`/history/${r.batchId}`} className="underline text-xs">Upload</Link></td></tr>))}</tbody></TableWrap>
        </Section>
      </div>
    </>
  );
}
