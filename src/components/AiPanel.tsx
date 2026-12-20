import { useEffect, useMemo, useState } from 'react';
import { Section, Spinner } from '@/components/ui';
import { api } from '@/lib/api';
import { useFetch } from '@/hooks/useFetch';
import { AUTO_FREE, DEFAULT_AI_CONFIG, GEMINI_DEFAULT, KEY_NAME, PROVIDER_LABEL, type AiConfig, type ModelRef, type Provider } from '@shared/ai';

interface Model { id: string; name: string; free: boolean; context: number }
interface Cfg { config: AiConfig; keys: Record<Provider, boolean>; claudePresets: { id: string; label: string; note: string }[] }
const PROVIDERS: Provider[] = ['openrouter', 'anthropic', 'gemini'];
const ctx = (n: number) => (n >= 1000 ? `${Math.round(n / 1000)}k context` : '');

function Picker({ title, value, onChange, cfg, models, modelsErr, allowNone }: {
  title: string; value: ModelRef | null; onChange: (v: ModelRef | null) => void; cfg: Cfg; models: Model[]; modelsErr: string; allowNone?: boolean;
}) {
  const [freeOnly, setFreeOnly] = useState(true);
  const p = value?.provider ?? null;
  const shown = useMemo(() => models.filter((m) => !freeOnly || m.free), [models, freeOnly]);
  const pick = (provider: Provider | 'none') => {
    if (provider === 'none') return onChange(null);
    onChange({ provider, model: provider === 'openrouter' ? AUTO_FREE : provider === 'anthropic' ? cfg.claudePresets[0].id : GEMINI_DEFAULT });
  };
  const seg = (id: Provider | 'none', label: string, ready = true) => {
    const on = (id === 'none' ? p === null : p === id);
    return (
      <button type="button" key={id} aria-pressed={on} onClick={() => pick(id)}
        className={`min-h-[44px] px-3 text-sm border-r border-line last:border-r-0 text-left ${on ? 'bg-kvs-soft font-semibold' : 'hover:bg-paper-warm'}`}>
        {label}{!ready && <span className="block text-xs font-normal text-ink-mute">key not set</span>}
      </button>
    );
  };
  return (
    <fieldset className="border border-line rounded p-4">
      <legend className="px-1 text-sm font-semibold">{title}</legend>
      <div role="group" aria-label={`${title} provider`} className="inline-flex flex-wrap border border-line-strong rounded bg-paper overflow-hidden">
        {allowNone && seg('none', 'None')}
        {PROVIDERS.map((id) => seg(id, PROVIDER_LABEL[id], cfg.keys[id]))}
      </div>
      {value?.provider === 'openrouter' && (
        <div className="mt-3">
          <label className="flex items-center gap-2 text-sm min-h-[44px]"><input type="checkbox" className="h-5 w-5 accent-black" checked={freeOnly} onChange={(e) => setFreeOnly(e.target.checked)} /> Show free models only</label>
          <label className="label" htmlFor={`${title}-m`}>Model</label>
          <select id={`${title}-m`} className="field" value={value.model} onChange={(e) => onChange({ provider: 'openrouter', model: e.target.value })}>
            <option value={AUTO_FREE}>Automatic: best available free vision model (recommended)</option>
            {shown.map((m) => <option key={m.id} value={m.id}>{m.name}{m.free ? ' (free)' : ''}{m.context ? ` · ${ctx(m.context)}` : ''}</option>)}
            {value.model !== AUTO_FREE && !shown.some((m) => m.id === value.model) && <option value={value.model}>{value.model}</option>}
          </select>
          <p className="text-xs text-ink-mute mt-1">{modelsErr || (models.length ? `${models.length} vision-capable models loaded live from OpenRouter. Automatic mode tries up to three free models in turn and survives retirements.` : 'Loading models…')}</p>
        </div>
      )}
      {value?.provider === 'anthropic' && (
        <div className="mt-3">
          <label className="label" htmlFor={`${title}-c`}>Claude model</label>
          <select id={`${title}-c`} className="field" value={cfg.claudePresets.some((c) => c.id === value.model) ? value.model : '__other'} onChange={(e) => onChange({ provider: 'anthropic', model: e.target.value === '__other' ? '' : e.target.value })}>
            {cfg.claudePresets.map((c) => <option key={c.id} value={c.id}>{c.label} · {c.note}</option>)}<option value="__other">Other model ID…</option>
          </select>
          {!cfg.claudePresets.some((c) => c.id === value.model) && <input aria-label="Claude model ID" className="field mt-2" placeholder="model ID" value={value.model} onChange={(e) => onChange({ provider: 'anthropic', model: e.target.value.trim() })} />}
          <p className="text-xs text-ink-mute mt-1">Paid. Uses your own Anthropic account, not OpenRouter.</p>
        </div>
      )}
      {value?.provider === 'gemini' && (
        <div className="mt-3"><label className="label" htmlFor={`${title}-g`}>Gemini model ID</label>
          <input id={`${title}-g`} className="field" value={value.model} onChange={(e) => onChange({ provider: 'gemini', model: e.target.value.trim() })} /></div>
      )}
      {value && !cfg.keys[value.provider] && <p role="alert" className="text-sm text-bad mt-3">Add the {KEY_NAME[value.provider]} secret in Cloudflare before you can use this.</p>}
    </fieldset>
  );
}

export default function AiPanel() {
  const cfgQ = useFetch<Cfg>('/api/ai/config');
  const modelsQ = useFetch<{ models: Model[] }>('/api/ai/models');
  const [cfg, setCfg] = useState<AiConfig>(DEFAULT_AI_CONFIG);
  const [adminKey, setAdminKey] = useState('');
  const [busy, setBusy] = useState<'' | 'save' | 'test'>(''), [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => { if (cfgQ.data) setCfg(cfgQ.data.config); }, [cfgQ.data]);
  if (!cfgQ.data) return <Section title="AI image reading (administrator)"><p className="p-4 text-sm text-ink-soft">{cfgQ.error || 'Loading…'}</p></Section>;
  const c = cfgQ.data;
  const usingFree = [cfg.primary, cfg.fallback].some((r) => r?.provider === 'openrouter' && (r.model === AUTO_FREE || r.model.endsWith(':free')));
  const set = (patch: Partial<AiConfig>) => { setCfg((x) => ({ ...x, ...patch })); setMsg(null); };

  async function save() {
    setBusy('save'); setMsg(null);
    try { await api('/api/ai/config', { method: 'PUT', body: { config: cfg, adminKey } }); setMsg({ ok: true, text: 'Saved. New uploads will use this model.' }); setAdminKey(''); cfgQ.reload(); }
    catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : 'Could not save.' }); } finally { setBusy(''); }
  }
  async function test() {
    setBusy('test'); setMsg(null);
    try { const r = await api<{ ok: boolean; note?: string; error?: string }>('/api/ai/test', { method: 'POST', body: cfg.primary }); setMsg({ ok: r.ok, text: r.ok ? `${r.note}. This checks the key and model name, not image quality.` : r.error ?? 'Test failed.' }); }
    catch (e) { setMsg({ ok: false, text: e instanceof Error ? e.message : 'Test failed.' }); } finally { setBusy(''); }
  }
  return (
    <Section title="AI image reading (administrator)" note="Chooses which AI reads the photographed lists. Changes need the administrator key.">
      <div className="p-4 grid gap-4">
        <Picker title="Primary model" value={cfg.primary} onChange={(v) => v && set({ primary: v })} cfg={c} models={modelsQ.data?.models ?? []} modelsErr={modelsQ.error} />
        <Picker title="Fallback model (used if the primary fails)" allowNone value={cfg.fallback} onChange={(v) => set({ fallback: v })} cfg={c} models={modelsQ.data?.models ?? []} modelsErr={modelsQ.error} />
        <label className="flex items-start gap-3 text-sm"><input type="checkbox" className="h-5 w-5 mt-0.5 accent-black shrink-0" checked={cfg.privacyStrict} onChange={(e) => set({ privacyStrict: e.target.checked })} />
          <span><b>Strict privacy (OpenRouter only):</b> only use providers that do not store prompts or train on them. Many free models are unavailable with this on.</span></label>
        {usingFree && !cfg.privacyStrict && (
          <p className="text-sm border border-kvs bg-kvs-soft rounded p-3">Free models may be run by providers that log or train on what you send, which includes student names and classes. Use only synthetic test lists with free models, and switch to the Claude API or turn on strict privacy before using real records.</p>
        )}
        <div className="grid sm:grid-cols-[1fr_auto_auto] gap-3 items-end">
          <div><label className="label" htmlFor="ai-admin">Administrator key</label><input id="ai-admin" type="password" className="field" autoComplete="off" value={adminKey} onChange={(e) => setAdminKey(e.target.value)} /></div>
          <button type="button" className="btn-secondary" disabled={!!busy || !cfg.primary.model} onClick={test}>{busy === 'test' && <Spinner />} Test connection</button>
          <button type="button" className="btn-primary" disabled={!!busy || !adminKey || !cfg.primary.model} onClick={save}>{busy === 'save' && <Spinner />} Save model</button>
        </div>
        {msg && <p role={msg.ok ? 'status' : 'alert'} className={`text-sm ${msg.ok ? 'text-ok' : 'text-bad'}`}>{msg.text}</p>}
      </div>
    </Section>
  );
}
