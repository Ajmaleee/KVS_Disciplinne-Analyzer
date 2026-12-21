import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Camera, ImagePlus, X } from 'lucide-react';
import PageHeader from '@/components/PageHeader';
import { Badge, ErrorNote, Flag, Spinner, TableWrap, classLabel } from '@/components/ui';
import { shrinkImage } from '@/lib/image';
import { useAuth } from '@/hooks/useAuth';
import { todayIST } from '@shared/periods';

interface Item { id: string; file: File; url: string }
interface Result {
  batchId: string; status: string; extractedCount: number; uncertainCount: number; duplicateCount: number; failedImages: number; errors: string[]; newCategories?: string[];
  records: { recordId: string; studentName: string | null; class: string | null; section: string | null; reason: string | null; uncertain: boolean; duplicateStatus: string; confidence: number }[];
}
const MAX = 10;

export default function Upload() {
  const { expire } = useAuth();
  const [items, setItems] = useState<Item[]>([]);
  const [date, setDate] = useState(todayIST());
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState<Result | null>(null);
  const key = useRef(crypto.randomUUID()); // one key per submission attempt; prevents double processing
  const urls = useRef<string[]>([]);
  useEffect(() => () => urls.current.forEach(URL.revokeObjectURL), []);

  function add(files: FileList | null) {
    if (!files) return;
    setError(''); setResult(null);
    const next = [...files].map((file) => { const url = URL.createObjectURL(file); urls.current.push(url); return { id: crypto.randomUUID(), file, url }; });
    setItems((cur) => { const all = [...cur, ...next]; if (all.length > MAX) setError(`Only ${MAX} photos per upload. Extra photos were not added.`); return all.slice(0, MAX); });
    key.current = crypto.randomUUID();
  }

  async function submit() {
    if (!items.length || busy) return;
    setError(''); setResult(null);
    try {
      setBusy('Preparing photos');
      const small = await Promise.all(items.map((i) => shrinkImage(i.file)));
      const form = new FormData();
      small.forEach((f) => form.append('images', f)); form.append('caughtDate', date); form.append('uploadKey', key.current);
      setBusy('Reading the list with AI. This can take up to a minute.');
      const res = await fetch('/api/upload', { method: 'POST', body: form, credentials: 'same-origin' });
      const data = (await res.json().catch(() => ({}))) as Result & { error?: string };
      if (res.status === 401) { expire(); return; }
      if (!res.ok) throw new Error(data.error ?? 'The upload failed. Try again.');
      setResult(data as Result); setItems([]); key.current = crypto.randomUUID();
    } catch (e) {
      setError(e instanceof TypeError ? 'You appear to be offline. Check your connection and try again.' : e instanceof Error ? e.message : 'The upload failed.');
    } finally { setBusy(''); }
  }

  return (
    <>
      <PageHeader title="Upload Records" description="Photograph the defaulter list or choose photos. Photos are read once and then discarded; only the extracted text is saved." />
      <div className="grid lg:grid-cols-[1fr_320px] gap-6 items-start">
        <div className="panel p-5">
          <div className="flex flex-wrap gap-3">
            <label className="btn-primary cursor-pointer"><Camera size={18} aria-hidden /> Take photo
              <input className="sr-only" type="file" accept="image/*" capture="environment" onChange={(e) => { add(e.target.files); e.target.value = ''; }} /></label>
            <label className="btn-secondary cursor-pointer"><ImagePlus size={18} aria-hidden /> Choose photos or files
              <input className="sr-only" type="file" accept="image/jpeg,image/png,image/heic,image/heif,image/webp" multiple onChange={(e) => { add(e.target.files); e.target.value = ''; }} /></label>
          </div>
          {items.length === 0 ? (
            <p className="mt-6 border border-dashed border-line-strong rounded p-8 text-center text-sm text-ink-soft">No photos added yet. Use the buttons above. You can add up to {MAX} photos of the same day.</p>
          ) : (
            <ul className="mt-5 grid grid-cols-2 sm:grid-cols-3 gap-3">
              {items.map((i, n) => (
                <li key={i.id} className="relative border border-line rounded overflow-hidden bg-paper-warm">
                  <img src={i.url} alt={`Photo ${n + 1}`} className="h-36 w-full object-cover" />
                  <button aria-label={`Remove photo ${n + 1}`} disabled={!!busy} onClick={() => setItems((c) => c.filter((x) => x.id !== i.id))}
                    className="absolute top-1 right-1 h-9 w-9 grid place-items-center rounded bg-paper/95 border border-line"><X size={16} /></button>
                </li>
              ))}
            </ul>
          )}
          {error && <div className="mt-4"><ErrorNote message={error} /></div>}
        </div>

        <div className="panel p-5">
          <label htmlFor="d" className="label">Date the students were caught</label>
          <input id="d" type="date" className="field" value={date} max={todayIST()} onChange={(e) => e.target.value && setDate(e.target.value)} />
          <p className="text-xs text-ink-mute mt-1">Photos of one list should all be for this date.</p>
          <button className="btn-primary w-full mt-4" disabled={!items.length || !!busy} onClick={submit}>{busy ? <Spinner /> : null} {busy ? 'Working' : `Read and save ${items.length || ''} ${items.length === 1 ? 'photo' : 'photos'}`}</button>
          {busy && <p role="status" className="text-sm text-ink-soft mt-3">{busy}</p>}
          <p className="text-xs text-ink-mute mt-3">Records are saved automatically. Unclear rows are flagged, never dropped.</p>
        </div>
      </div>

      {result && (
        <section className="panel mt-6" aria-live="polite">
          <div className="p-4 border-b border-line flex flex-wrap items-center gap-3">
            <Badge kind={result.status} />
            <span className="text-sm"><b>{result.extractedCount}</b> records saved · <b>{result.uncertainCount}</b> uncertain · <b>{result.duplicateCount}</b> possible duplicates{result.failedImages ? ` · ${result.failedImages} photo(s) failed` : ''}</span>
            <Link className="underline text-sm ml-auto" to={`/history/${result.batchId}`}>Open this upload</Link>
          </div>
          {!!result.newCategories?.length && <p className="px-4 pt-3 text-sm"><Flag>New category</Flag> {result.newCategories.join(', ')} was created and will be used for matching entries from now on.</p>}
          {result.errors.map((e) => <p key={e} className="px-4 pt-3 text-sm text-bad">{e} Upload that photo again.</p>)}
          {result.records.length === 0 && result.failedImages === 0 && <p className="p-4 text-sm text-ink-soft">No defaulter rows were found in the photo. Check that the whole list is visible and in focus.</p>}
          {result.records.length > 0 && (
            <TableWrap><thead><tr>{['Student', 'Class', 'Reason', 'Confidence', ''].map((h) => <th key={h} className="th">{h}</th>)}</tr></thead>
              <tbody>{result.records.map((r) => (
                <tr key={r.recordId}><td className="td">{r.studentName ?? <span className="text-ink-mute">Name not read</span>}</td><td className="td">{classLabel(r.class, r.section)}</td><td className="td">{r.reason ?? 'Not read'}</td>
                  <td className="td tabular-nums">{Math.round(r.confidence * 100)}%</td>
                  <td className="td space-x-1">{r.uncertain && <Flag>Check against the paper</Flag>}{r.duplicateStatus === 'possible_duplicate' && <Flag>Possible duplicate</Flag>}</td></tr>))}</tbody></TableWrap>
          )}
        </section>
      )}
    </>
  );
}
