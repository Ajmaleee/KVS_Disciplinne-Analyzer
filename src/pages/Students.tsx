import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import PageHeader from '@/components/PageHeader';
import { Empty, ErrorNote, Section, Skeleton, TableWrap, classLabel } from '@/components/ui';
import { useFetch } from '@/hooks/useFetch';
import { prettyDate } from '@shared/periods';

interface S { studentId: string; name: string; class: string; section: string | null; totalRecordedIncidents: number; lastRecordedAt: string; firstRecordedAt: string }

export default function Students() {
  const [q, setQ] = useState(''), [dq, setDq] = useState('');
  useEffect(() => { const t = setTimeout(() => setDq(q.trim()), 300); return () => clearTimeout(t); }, [q]);
  const { data, error, loading, reload } = useFetch<{ students: S[]; total: number }>(`/api/students?q=${encodeURIComponent(dq)}`);
  return (
    <>
      <PageHeader title="Students" description="Only students who have appeared in a defaulter list are shown. Search by name, class or section (for example “rahul 8a”)." />
      <div className="relative max-w-md mb-4">
        <Search size={18} className="absolute left-3 top-3.5 text-ink-mute" aria-hidden />
        <input className="field pl-10" type="search" placeholder="Search students" aria-label="Search students" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {error && <ErrorNote message={error} onRetry={reload} />}
      {loading && !data ? <Skeleton h="h-64" /> : data && (
        <Section title={`${data.total} ${data.total === 1 ? 'student' : 'students'}`} note={data.total > 100 ? 'Showing the 100 with the most entries. Refine your search to narrow the list.' : undefined}>
          {data.students.length === 0 ? <Empty title={dq ? 'No recorded student matches that search' : 'No students recorded yet'} hint={dq ? 'Try a shorter name or only the class.' : 'Students appear here after their first upload.'} /> : (
            <TableWrap><thead><tr>{['Student', 'Class', 'Total entries', 'First recorded', 'Last recorded'].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
              <tbody>{data.students.map((s) => (
                <tr key={s.studentId} className="hover:bg-paper-warm"><td className="td"><Link className="underline font-medium" to={`/students/${s.studentId}`}>{s.name}</Link></td>
                  <td className="td">{classLabel(s.class, s.section)}</td><td className="td tabular-nums font-semibold">{s.totalRecordedIncidents}</td>
                  <td className="td whitespace-nowrap">{prettyDate(s.firstRecordedAt)}</td><td className="td whitespace-nowrap">{prettyDate(s.lastRecordedAt)}</td></tr>))}</tbody></TableWrap>
          )}
        </Section>
      )}
    </>
  );
}
