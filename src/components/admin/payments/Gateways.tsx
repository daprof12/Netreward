import { useState } from 'react';
import { ChevronDown, Copy, ExternalLink } from 'lucide-react';
import { btn, Note, Stats, Tag, Two } from '@/components/admin/list';
import type { Rows } from '@/lib/adminList';
import { confirmAction } from '@/lib/confirm';
import { GATEWAY_FIELDS, GATEWAY_REGISTRY, type GatewayDefinition, type GatewayId } from '@/lib/paymentGateways';
import { supabase } from '@/lib/supabase';
import { message, ui } from '@/lib/treasury';
import { useToastStore } from '@/stores/useToastStore';

type Config = Record<string, any>;
export interface Stored { kvKey: string; config: Config }
/** The server can only take payments with these. For the others the keys can be kept, but nothing uses them yet. */
const WORKS: GatewayId[] = ['opay', 'paystack', 'flutterwave'];
const OPAY = ['opay_merchant_id', 'opay_public_key', 'opay_secret_key', 'opay_environment', 'opay_callback_url', 'opay_enabled'];

export async function loadGateways(): Promise<Stored[]> {
  const { data, error } = await supabase.from('kv_settings').select('key, value').in('key', [...GATEWAY_REGISTRY.filter(g => g.id !== 'opay').map(g => g.kvKey), ...OPAY]);
  if (error) throw new Error(error.message);
  const opay: Config = {}, out: Stored[] = [{ kvKey: 'opay_merchant_id', config: opay }];
  for (const row of data ?? []) {
    if (OPAY.includes(row.key)) { opay[row.key] = row.value ?? ''; if (row.key === 'opay_enabled') opay.enabled = String(row.value) === 'true'; continue; }
    let config: Config = {};
    try { config = typeof row.value === 'string' ? JSON.parse(row.value) : row.value ?? {}; } catch { /* unreadable settings count as empty */ }
    out.push({ kvKey: row.key, config });
  }
  return out;
}

// Browsers can fill a saved email and password into these fields. Those must never be stored as payment keys.
const STARTS: Record<string, Record<string, RegExp>> = {
  paystack: { publicKey: /^pk_(test|live)_/, secretKey: /^sk_(test|live)_/ },
  flutterwave: { publicKey: /^FLWPUBK/, secretKey: /^FLWSECK/ },
  opay: { opay_public_key: /^OPAY/, opay_secret_key: /^OPAY/ },
};
function wrongKey(g: GatewayDefinition, cfg: Config): string | null {
  for (const f of GATEWAY_FIELDS[g.id] ?? []) {
    const value = String(cfg[f.key] ?? '').trim();
    if (!value || f.type === 'select') continue;
    if (f.type === 'url') { if (!/^https:\/\//i.test(value)) return `${f.label} must start with https://`; continue; }
    if (value.includes('@')) return `${f.label} contains an email address. Clear it and paste the key.`;
    const start = STARTS[g.id]?.[f.key];
    if (start && !start.test(value)) return `${f.label} is not a ${g.name} key. Your browser may have filled in a password. Clear it and paste the key.`;
  }
  return null;
}
/** Without these the payment cannot start or be confirmed. */
const NEED: Partial<Record<GatewayId, string[]>> = { opay: ['opay_merchant_id', 'opay_public_key', 'opay_secret_key'], paystack: ['secretKey'], flutterwave: ['secretKey', 'webhookSecret'] };
const missing = (g: GatewayDefinition, cfg: Config) => (NEED[g.id] ?? []).filter(k => !String(cfg[k] ?? '').trim()).map(k => GATEWAY_FIELDS[g.id].find(f => f.key === k)?.label ?? k);
/** Which set of keys is stored, read from the key itself and not from the choice above it. */
const mode = (g: GatewayDefinition, cfg: Config) => { const k = String(cfg.secretKey ?? ''); return g.id === 'opay' ? (cfg.opay_environment === 'production' ? 'live' : 'test') : /live/i.test(k) || (g.id === 'flutterwave' && k && !/TEST/.test(k)) ? 'live' : 'test'; };
const METHOD = { popup: 'Opens a window', redirect: 'Opens the payment page', async: 'The person confirms on their phone' };

export default function Gateways({ data }: { data: Rows<Stored> }) {
  const of = (g: GatewayDefinition) => data.rows?.find(r => r.kvKey === g.kvKey)?.config ?? {};
  const on = GATEWAY_REGISTRY.filter(g => of(g).enabled === true), ready = on.filter(g => WORKS.includes(g.id) && !missing(g, of(g)).length);
  const groups: [string, GatewayDefinition[]][] = [['Can take payments', GATEWAY_REGISTRY.filter(g => WORKS.includes(g.id))], ['Not built yet', GATEWAY_REGISTRY.filter(g => !WORKS.includes(g.id))]];
  return (
    <div className="space-y-5">
      <Stats ready={!!data.rows} items={[
        { label: 'People can pay with', value: ready.length ? ready.map(g => g.name).join(', ') : 'None', warn: !ready.length }, { label: 'Real money', value: ready.some(g => mode(g, of(g)) === 'live') ? 'Yes' : 'No, only tests', warn: !!ready.length && !ready.some(g => mode(g, of(g)) === 'live') },
        { label: 'On, but keys are missing', value: String(on.filter(g => WORKS.includes(g.id)).length - ready.length), warn: on.filter(g => WORKS.includes(g.id)).length > ready.length }, { label: 'Not built yet', value: String(GATEWAY_REGISTRY.length - WORKS.length), note: 'The app cannot charge with them' },
      ]} />
      {data.error && <Note tone="bad">The settings could not be loaded: {data.error}</Note>}
      {data.rows && groups.map(([title, list]) => (
        <section key={title}><h2 className="font-bold">{title}</h2>
          {title === 'Not built yet' && <p className="text-sm text-text-secondary mt-1">You can keep keys here, but these cannot be switched on until the payment is built on the server.</p>}
          <div className="space-y-3 mt-3">{list.map(g => <Gateway key={g.id} g={g} stored={of(g)} works={WORKS.includes(g.id)} reload={data.reload} />)}</div>
        </section>))}
    </div>
  );
}

function Gateway({ g, stored, works, reload }: { g: GatewayDefinition; stored: Config; works: boolean; reload: () => Promise<void> }) {
  const { showToast } = useToastStore();
  const [open, setOpen] = useState(false), [draft, setDraft] = useState<Config>({}), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const cfg = { ...stored, ...draft }, enabled = stored.enabled === true, dirty = Object.keys(draft).some(k => draft[k] !== (stored[k] ?? '')), gaps = missing(g, stored);
  const hook = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/${g.id}-webhook`, m = mode(g, stored);

  const write = async (rows: { key: string; value: unknown }[], done: string) => {
    setBusy(true); setError('');
    const { error: e } = await supabase.from('kv_settings').upsert(rows, { onConflict: 'key' });
    setBusy(false);
    if (e) { setError(message(e)); return false; }
    showToast(done, 'success'); await reload(); return true;
  };
  const clean = (c: Config) => Object.fromEntries(Object.entries(c).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v]));
  const save = async () => {
    const c = clean(cfg), wrong = wrongKey(g, c);
    if (wrong) return setError(wrong);
    const ok = await write(g.id === 'opay' ? OPAY.filter(k => k !== 'opay_enabled' && k in c).map(k => ({ key: k, value: c[k] ?? '' })) : [{ key: g.kvKey, value: c }], `${g.name} is saved.`);
    if (ok) setDraft({});
  };
  const toggle = async () => {
    if (dirty) { setOpen(true); return setError('Save or undo your changes first.'); }
    if (!enabled) {
      const wrong = wrongKey(g, stored) ?? (gaps.length ? `Fill in first: ${gaps.join(', ')}.` : null);
      if (wrong) { setOpen(true); return setError(wrong); }
    }
    if (!(await confirmAction({ title: enabled ? `Switch ${g.name} off?` : `Switch ${g.name} on?`, message: enabled ? 'People can no longer buy NRT with it. Payments that already started are still counted.' : m === 'live' ? 'People can buy NRT with real money at once.' : 'These are test keys. Anyone can then get NRT with a test card, without paying real money.', confirmLabel: enabled ? 'Switch off' : 'Switch on', danger: enabled || m !== 'live' }))) return;
    await write([g.id === 'opay' ? { key: 'opay_enabled', value: enabled ? 'false' : 'true' } : { key: g.kvKey, value: { ...stored, enabled: !enabled } }], `${g.name} is ${enabled ? 'off' : 'on'}.`);
  };

  return (
    <article className={ui.card}>
      <div className="flex flex-wrap items-center gap-3 p-4">
        <button className="flex items-center gap-3 flex-1 min-w-56 text-left" aria-expanded={open} onClick={() => setOpen(o => !o)}>
          <span className="w-11 h-11 rounded-xl bg-white border border-glass-border flex items-center justify-center shrink-0 text-xl" aria-hidden="true">{g.logoUrl ? <img src={g.logoUrl} alt="" className="w-7 h-7 object-contain" /> : g.flag}</span>
          <span className="flex-1 min-w-0"><Two top={g.name} under={`${g.region}, fee ${g.fees}`} /></span><ChevronDown size={18} aria-hidden="true" className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        <Tag tone={!works ? 'plain' : enabled ? (gaps.length ? 'bad' : m === 'live' ? 'good' : 'warn') : 'plain'}>{!works ? (enabled ? 'On, but not built' : 'Not built') : enabled ? (gaps.length ? 'Keys missing' : m === 'live' ? 'On' : 'On, test keys') : 'Off'}</Tag>
        {(works || enabled) && <button className={enabled ? btn.bad : btn.good} disabled={busy} onClick={toggle}>{enabled ? 'Switch off' : 'Switch on'}</button>}
      </div>
      {open && <form className="border-t border-glass-border p-4 space-y-4" autoComplete="off" onSubmit={e => { e.preventDefault(); void save(); }}>
        <p className="flex flex-wrap justify-between gap-2 text-sm text-text-secondary"><span>{METHOD[g.method]}. Currencies: {g.currencies.join(', ')}</span><a href={g.docs} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-bold text-accent-primary">Their guide<ExternalLink size={14} aria-hidden="true" /></a></p>
        <div className="grid md:grid-cols-2 gap-4">{(GATEWAY_FIELDS[g.id] ?? []).map(f => { const id = `g-${g.id}-${f.key}`; return (
          <div key={f.key}><label className={ui.label} htmlFor={id}>{f.label}</label>{f.type === 'select'
            ? <select id={id} className={ui.input} value={cfg[f.key] ?? ''} onChange={e => setDraft({ ...draft, [f.key]: e.target.value })}>{!cfg[f.key] && <option value="">Choose</option>}{f.options?.map(o => <option key={o.value} value={o.value}>{o.label.replace(/^[^\w]+/, '')}</option>)}</select>
            : <input id={id} name={`gateway-${g.id}-${f.key}`} type={f.type === 'password' ? 'password' : 'text'} autoComplete={f.type === 'password' ? 'new-password' : 'off'} data-1p-ignore data-lpignore="true" spellCheck={false} className={ui.input} placeholder={f.placeholder} value={cfg[f.key] ?? ''} onChange={e => { setError(''); setDraft({ ...draft, [f.key]: e.target.value }); }} />}</div>); })}</div>
        {(g.id === 'paystack' || g.id === 'flutterwave') && <div className="text-sm"><p className="text-text-secondary">Paste this address as the webhook URL in your {g.name} dashboard. Leave the {g.id === 'paystack' ? 'Callback' : 'Redirect'} URL above empty.</p><p className="flex items-center gap-2 mt-2"><code className="min-w-0 flex-1 break-all text-xs bg-bg-secondary border border-glass-border rounded-lg px-3 py-2.5">{hook}</code><button type="button" className={ui.soft} onClick={() => navigator.clipboard.writeText(hook).then(() => showToast('Copied', 'success'), () => showToast('Could not copy', 'error'))}><Copy size={15} aria-hidden="true" />Copy</button></p></div>}
        {error && <p role="alert" className={`text-sm ${ui.bad}`}>{error}</p>}
        <div className="flex gap-2 justify-end">{dirty && <button type="button" className={btn.soft} onClick={() => { setDraft({}); setError(''); }}>Undo</button>}<button className={btn.strong} disabled={busy || !dirty}>{busy ? 'Saving' : 'Save'}</button></div>
      </form>}
      {!open && error && <p role="alert" className={`px-4 pb-4 text-sm ${ui.bad}`}>{error}</p>}
    </article>
  );
}
