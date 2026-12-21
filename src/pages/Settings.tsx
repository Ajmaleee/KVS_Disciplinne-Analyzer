import { useEffect, useState, type FormEvent } from 'react';
import PageHeader from '@/components/PageHeader';
import AiPanel from '@/components/AiPanel';
import { Badge, ErrorNote, Section, Skeleton, Spinner } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { useFetch } from '@/hooks/useFetch';
import { DEFAULT_SETTINGS, type Settings as S } from '@shared/types';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
interface Status { version: string; firestore: { ok: boolean; note: string }; ai: { ok: boolean; note: string }; resend: { ok: boolean; note: string }; lastUpload: string | null; lastReport: string | null }
const fmt = (s: string | null) => (s ? new Date(s).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' }) : 'Never');

export default function Settings() {
  const { expire } = useAuth();
  const load = useFetch<{ settings: S }>('/api/settings');
  const status = useFetch<Status>('/api/status');
  const [s, setS] = useState<S>(DEFAULT_SETTINGS);
  const [saving, setSaving] = useState(false), [saved, setSaved] = useState(false), [err, setErr] = useState('');
  const [adminKey, setAdminKey] = useState(''), [newKey, setNewKey] = useState(''), [rot, setRot] = useState(false), [rotErr, setRotErr] = useState('');
  useEffect(() => { if (load.data) setS(load.data.settings); }, [load.data]);
  const set = <K extends keyof S>(k: K, v: S[K]) => { setS((c) => ({ ...c, [k]: v })); setSaved(false); };

  async function save(e: FormEvent) {
    e.preventDefault(); setSaving(true); setErr(''); setSaved(false);
    try { await api('/api/settings', { method: 'PUT', body: s }); setSaved(true); } catch (x) { setErr(x instanceof Error ? x.message : 'Could not save.'); } finally { setSaving(false); }
  }
  async function rotate(e: FormEvent) {
    e.preventDefault(); setRot(true); setRotErr('');
    try { await api('/api/auth/rotate-key', { method: 'POST', body: { adminKey, newKey } }); expire(); }
    catch (x) { setRotErr(x instanceof Error ? x.message : 'Could not rotate the key.'); setRot(false); }
  }
  const row = (label: string, st?: { ok: boolean; note: string }) => (
    <li className="flex justify-between gap-3 px-4 py-3 text-sm"><span>{label}</span>{st ? <span className="flex items-center gap-2"><span className="text-ink-soft">{st.note}</span><Badge kind={st.ok ? 'completed' : 'failed'}>{st.ok ? 'OK' : 'Problem'}</Badge></span> : <span className="text-ink-soft">…</span>}</li>
  );

  return (
    <>
      <PageHeader title="Settings" />
      {load.error && <ErrorNote message={load.error} onRetry={load.reload} />}
      {load.loading && !load.data ? <Skeleton h="h-64" /> : (
        <div className="grid lg:grid-cols-2 gap-4 items-start">
          <form onSubmit={save} className="panel p-5 grid gap-4" noValidate>
            <h2 className="text-base font-semibold">School and Principal reporting</h2>
            <div><label className="label" htmlFor="sn">School name</label><input id="sn" className="field" value={s.schoolName} onChange={(e) => set('schoolName', e.target.value)} /></div>
            <div><label className="label" htmlFor="pe">Principal email</label><input id="pe" type="email" className="field" value={s.principalEmail} onChange={(e) => set('principalEmail', e.target.value)} />
              <p className="text-xs text-ink-mute mt-1">The sender address is set in the RESEND_FROM_EMAIL secret and must use a domain verified in Resend.</p></div>
            <label className="flex items-center gap-3 min-h-[44px]"><input type="checkbox" className="h-5 w-5 accent-black" checked={s.autoReportEnabled} onChange={(e) => set('autoReportEnabled', e.target.checked)} /> Send the weekly report automatically</label>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="label" htmlFor="wd">Day</label><select id="wd" className="field" value={s.reportWeekday} onChange={(e) => set('reportWeekday', +e.target.value)}>{DAYS.map((d, i) => <option key={d} value={i + 1}>{d}</option>)}</select></div>
              <div><label className="label" htmlFor="tm">Time (IST)</label><input id="tm" type="time" className="field" value={`${String(s.reportHour).padStart(2, '0')}:${String(s.reportMinute).padStart(2, '0')}`} onChange={(e) => { const [h, m] = e.target.value.split(':').map(Number); if (!Number.isNaN(h)) { set('reportHour', h); set('reportMinute', m); } }} /></div>
            </div>
            <p className="text-xs text-ink-mute -mt-2">Each report covers the previous Monday to Sunday. Timezone: Asia/Kolkata. The scheduler checks every 30 minutes, so delivery may be up to 30 minutes after the chosen time.</p>
            <label className="flex items-center gap-3 min-h-[44px]"><input type="checkbox" className="h-5 w-5 accent-black" checked={s.attachPdf} onChange={(e) => set('attachPdf', e.target.checked)} /> Attach the PDF report</label>
            <label className="flex items-center gap-3 min-h-[44px]"><input type="checkbox" className="h-5 w-5 accent-black" checked={s.includeStudentNames} onChange={(e) => set('includeStudentNames', e.target.checked)} /> Include student names in the PDF (never in the email body)</label>
            <label className="flex items-start gap-3 min-h-[44px]"><input type="checkbox" className="h-5 w-5 mt-0.5 accent-black shrink-0" checked={s.showDefaulterOfWeek} onChange={(e) => set('showDefaulterOfWeek', e.target.checked)} /> <span>Show the light-hearted “Defaulter of the Week” award on the dashboard and in reports. Turn off to hide student names from the award.</span></label>
            {err && <ErrorNote message={err} />}{saved && <p role="status" className="text-sm text-ok">Settings saved.</p>}
            <button className="btn-primary justify-self-start" disabled={saving}>{saving && <Spinner />} Save settings</button>
          </form>

          <div className="grid gap-4">
            <Section title="System status">
              <ul className="divide-y divide-line">
                {row('Firestore', status.data?.firestore)}{row('AI image reading', status.data?.ai)}{row('Resend', status.data?.resend)}
                <li className="flex justify-between px-4 py-3 text-sm"><span>Last successful upload</span><span className="text-ink-soft">{status.data ? fmt(status.data.lastUpload) : '…'}</span></li>
                <li className="flex justify-between px-4 py-3 text-sm"><span>Last successful report</span><span className="text-ink-soft">{status.data ? fmt(status.data.lastReport) : '…'}</span></li>
                <li className="flex justify-between px-4 py-3 text-sm"><span>Version</span><span className="text-ink-soft">{status.data?.version ?? '…'}</span></li>
              </ul>
            </Section>
            <form onSubmit={rotate} className="panel p-5" noValidate>
              <h2 className="text-base font-semibold">Rotate access key</h2>
              <p className="text-sm text-ink-soft mt-1 mb-4">Administrator only. Everyone, including you, is signed out and must use the new key. Sessions last 12 hours.</p>
              <label htmlFor="admin" className="label">Administrator key</label>
              <input id="admin" type="password" className="field mb-3" value={adminKey} onChange={(e) => setAdminKey(e.target.value)} autoComplete="off" />
              <label htmlFor="new" className="label">New shared access key</label>
              <input id="new" type="password" className="field" value={newKey} onChange={(e) => setNewKey(e.target.value)} autoComplete="new-password" />
              <p className="text-xs text-ink-mute mt-1">10 to 100 characters. Share it with staff yourself; it is never displayed again.</p>
              {rotErr && <p role="alert" className="text-sm text-bad mt-3">{rotErr}</p>}
              <button className="btn-primary mt-4" disabled={rot || !adminKey || newKey.length < 10}>{rot && <Spinner />} Rotate key</button>
            </form>
          </div>
          <div className="lg:col-span-2"><AiPanel /></div>
        </div>
      )}
    </>
  );
}
