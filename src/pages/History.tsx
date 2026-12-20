import { Link, useParams } from 'react-router-dom';
import PageHeader from '@/components/PageHeader';
import { Badge, Empty, ErrorNote, Flag, Section, Skeleton, TableWrap, classLabel } from '@/components/ui';
import { useFetch } from '@/hooks/useFetch';
import { prettyDate } from '@shared/periods';

type B = Record<string, string | number | null>;
const when = (iso: unknown) => new Date(String(iso)).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });

export function HistoryList() {
  const { data, error, loading, reload } = useFetch<{ batches: B[] }>('/api/batches');
  return (
    <>
      <PageHeader title="Upload History" description="Every upload is kept as its own batch. Photos are not stored." />
      {error && <ErrorNote message={error} onRetry={reload} />}
      {loading && !data ? <Skeleton h="h-56" /> : data && (
        <Section title={`${data.batches.length} uploads`}>
          {!data.batches.length ? <Empty title="No uploads yet" /> : (
            <TableWrap><thead><tr>{['Uploaded', 'For date', 'Photos', 'Records', 'Uncertain', 'Duplicates', 'Status'].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
              <tbody>{data.batches.map((b) => (
                <tr key={String(b.batchId)} className="hover:bg-paper-warm"><td className="td"><Link className="underline" to={`/history/${b.batchId}`}>{when(b.uploadedAt)}</Link></td>
                  <td className="td whitespace-nowrap">{prettyDate(String(b.caughtDate))}</td><td className="td">{b.imageCount}</td><td className="td tabular-nums">{b.extractedCount}</td>
                  <td className="td">{b.uncertainCount}</td><td className="td">{b.duplicateCount}</td><td className="td"><Badge kind={String(b.processingStatus)} /></td></tr>))}</tbody></TableWrap>
          )}
        </Section>
      )}
    </>
  );
}

export function HistoryDetail() {
  const { id } = useParams();
  const { data, error, loading, reload } = useFetch<{ batch: B; records: Record<string, string | number | boolean | null>[] }>(`/api/batches/${id}`);
  if (loading && !data) return <Skeleton h="h-64" />;
  if (error || !data) return <ErrorNote message={error || 'Upload not found.'} onRetry={reload} />;
  const { batch: b, records } = data;
  return (
    <>
      <PageHeader title="Upload details" description={`${when(b.uploadedAt)} · for ${prettyDate(String(b.caughtDate))}`} action={<Link to="/history" className="btn-secondary">All uploads</Link>} />
      <div className="panel p-4 mb-4 text-sm flex flex-wrap gap-x-6 gap-y-2 items-center">
        <Badge kind={String(b.processingStatus)} /><span>{b.imageCount} photos</span><span>{b.extractedCount} records</span><span>{b.uncertainCount} uncertain</span><span>{b.duplicateCount} possible duplicates</span>{b.aiModel && <span className="text-ink-soft">Read by {String(b.aiModel)}</span>}
        {b.error && <span className="text-bad w-full">{String(b.error)}</span>}
      </div>
      <Section title="Records in this upload">
        {!records.length ? <Empty title="No records were saved from this upload" /> : (
          <TableWrap><thead><tr>{['Student', 'Class', 'Reason', 'As written', 'Confidence', ''].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
            <tbody>{records.map((r) => (
              <tr key={String(r.recordId)}><td className="td">{r.studentId ? <Link className="underline" to={`/students/${r.studentId}`}>{r.studentName}</Link> : <span className="text-ink-mute">Name not read</span>}</td>
                <td className="td">{classLabel(r.class, r.section)}</td><td className="td">{r.reason ?? 'Not read'}</td><td className="td text-ink-soft">{r.originalReason}</td><td className="td tabular-nums">{Math.round(Number(r.confidence) * 100)}%</td>
                <td className="td space-x-1">{r.duplicateStatus === 'possible_duplicate' && <Flag>Possible duplicate</Flag>}{r.uncertain && <Flag>Uncertain</Flag>}</td></tr>))}</tbody></TableWrap>
        )}
      </Section>
    </>
  );
}
