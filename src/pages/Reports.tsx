import { useState } from 'react';
import { Download, Send } from 'lucide-react';
import PageHeader from '@/components/PageHeader';
import { Badge, Empty, ErrorNote, Section, Skeleton, Spinner, TableWrap } from '@/components/ui';
import { api } from '@/lib/api';
import { useFetch } from '@/hooks/useFetch';
import { previousWeekRange, prettyDate, prettyRange, todayIST } from '@shared/periods';

interface Preview { subject: string; html: string; recipient: string }
interface Log { id: string; kind: string; from: string; to: string; recipient: string; status: string; messageId: string | null; error: string | null; generatedAt: string }

export default function Reports() {
  const def = previousWeekRange(todayIST());
  const [from, setFrom] = useState(def.from), [to, setTo] = useState(def.to);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(''), [msg, setMsg] = useState(''), [err, setErr] = useState('');
  const log = useFetch<{ logs: Log[] }>('/api/reports/log');
  const qs = `from=${from}&to=${to}`, valid = from <= to && to <= todayIST();

  async function run(label: string, fn: () => Promise<void>) {
    setBusy(label); setErr(''); setMsg('');
    try { await fn(); } catch (e) { setErr(e instanceof Error ? e.message : 'Something went wrong.'); } finally { setBusy(''); }
  }
  const send = (kind: 'test' | 'manual' | 'scheduled', f = from, t = to) => run(kind, async () => {
    await api('/api/reports/send', { method: 'POST', body: { from: f, to: t, kind } });
    setMsg(kind === 'test' ? 'Test email sent to the Principal address.' : 'Report sent.'); log.reload();
  }).finally(() => log.reload());
  const dl = (kind: string) => `/api/reports/${kind}?${qs}`;

  return (
    <>
      <PageHeader title="Reports" description="The automatic weekly report and these manual reports use the same logic. Default period is the last full Monday to Sunday week." />
      <div className="panel p-5 mb-4">
        <div className="flex flex-wrap items-end gap-3">
          <div><label className="label" htmlFor="f">From</label><input id="f" type="date" className="field" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} /></div>
          <div><label className="label" htmlFor="t">To</label><input id="t" type="date" className="field" value={to} min={from} max={todayIST()} onChange={(e) => e.target.value && setTo(e.target.value)} /></div>
          <button className="btn-secondary" disabled={!valid || !!busy} onClick={() => run('preview', async () => setPreview(await api<Preview>(`/api/reports/preview?${qs}`)))}>{busy === 'preview' && <Spinner />} Preview</button>
          <a className="btn-secondary" aria-disabled={!valid} href={dl('pdf')}><Download size={16} aria-hidden /> PDF</a>
          <a className="btn-secondary" aria-disabled={!valid} href={`${dl('export')}&format=xlsx`}><Download size={16} aria-hidden /> Excel</a>
          <a className="btn-secondary" aria-disabled={!valid} href={`${dl('export')}&format=csv`}><Download size={16} aria-hidden /> CSV</a>
        </div>
        <div className="flex flex-wrap gap-3 mt-4 pt-4 border-t border-line">
          <button className="btn-secondary" disabled={!valid || !!busy} onClick={() => send('test')}>{busy === 'test' ? <Spinner /> : <Send size={16} aria-hidden />} Send test email</button>
          <button className="btn-primary" disabled={!valid || !!busy} onClick={() => { if (window.confirm(`Send the report for ${prettyRange({ from, to })} to the Principal?`)) send('manual'); }}>{busy === 'manual' ? <Spinner /> : <Send size={16} aria-hidden />} Send to Principal</button>
        </div>
        {msg && <p role="status" className="text-sm text-ok mt-3">{msg}</p>}
        {err && <div className="mt-3"><ErrorNote message={err} /></div>}
      </div>

      {preview && (
        <Section title="Email preview" note={`To: ${preview.recipient || 'No Principal email set'} · Subject: ${preview.subject}`} className="mb-4">
          <iframe title="Report email preview" sandbox="" srcDoc={preview.html} className="w-full h-[640px] bg-paper-warm" />
        </Section>
      )}

      <Section title="Delivery log">
        {log.error && <ErrorNote message={log.error} onRetry={log.reload} />}
        {log.loading && !log.data ? <Skeleton h="h-24" /> : !log.data?.logs.length ? <Empty title="No reports sent yet" /> : (
          <TableWrap><thead><tr>{['Generated', 'Period', 'Type', 'Recipient', 'Status', 'Message ID / error', ''].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
            <tbody>{log.data.logs.map((l) => (
              <tr key={l.id}><td className="td whitespace-nowrap">{new Date(l.generatedAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' })}</td>
                <td className="td whitespace-nowrap">{prettyDate(l.from)} to {prettyDate(l.to)}</td><td className="td">{l.kind}</td><td className="td">{l.recipient}</td><td className="td"><Badge kind={l.status} /></td>
                <td className="td text-xs break-all max-w-[260px]">{l.error ?? l.messageId}</td>
                <td className="td">{l.status === 'failed' && l.kind === 'scheduled' && <button className="btn-secondary !min-h-[36px]" disabled={!!busy} onClick={() => send('scheduled', l.from, l.to)}>Retry</button>}</td></tr>))}</tbody></TableWrap>
        )}
      </Section>
    </>
  );
}
