import { useState, type FormEvent } from 'react';
import { ExternalLink, ImagePlus, Pencil, Plus, Trash2 } from 'lucide-react';
import { btn, Facts, List, PageHead, Stats, Tag, Two, Window, type Tone } from '@/components/admin/list';
import { count, useRows, words } from '@/lib/adminList';
import { exchangerApi, type DbExchanger } from '@/lib/adminApi';
import { confirmAction } from '@/lib/confirm';
import { COUNTRIES } from '@/lib/countries';
import { webLink } from '@/lib/links';
import { supabase } from '@/lib/supabase';
import { message, nrt, readNumber, ui, when } from '@/lib/treasury';
import { useToastStore } from '@/stores/useToastStore';
import { usePageTitle } from '@/hooks/usePageTitle';

const STATUS: Record<string, [string, Tone]> = { verified: ['Shown to people', 'good'], pending: ['Not checked yet', 'warn'], suspended: ['Suspended', 'bad'] };
const COLOURS: [string, string][] = [['', 'No colour'], ['bg-blue-500/10 text-blue-500', 'Blue'], ['bg-emerald-500/10 text-emerald-500', 'Green'], ['bg-amber-500/10 text-amber-500', 'Amber'], ['bg-red-500/10 text-red-500', 'Red'], ['bg-purple-500/10 text-purple-500', 'Purple']];
const Status = ({ s }: { s: string }) => { const [l, t] = STATUS[s] ?? [words(s), 'plain' as Tone]; return <Tag tone={t}>{l}</Tag>; };
const Logo = ({ x }: { x: { logo_url?: string | null; name?: string } }) => <span className="w-10 h-10 rounded-xl bg-bg-secondary border border-glass-border flex items-center justify-center overflow-hidden shrink-0 font-bold" aria-hidden="true">{x.logo_url ? <img src={x.logo_url} alt="" className="w-full h-full object-cover" /> : x.name?.[0]?.toUpperCase() ?? '?'}</span>;

export default function AdminExchangers() {
  usePageTitle('Admin — Exchangers');
  const { showToast } = useToastStore();
  const data = useRows(exchangerApi.fetchAll), rows = data.rows ?? [], [picked, setPicked] = useState<Record<string, string>>({});
  const [openId, setOpenId] = useState<string | null>(null), [edit, setEdit] = useState<Partial<DbExchanger> | null>(null);
  const x = rows.find(r => r.id === openId) ?? null, n = (s: string) => rows.filter(r => r.status === s).length;
  const run = async (what: () => Promise<unknown>, done: string) => { try { await what(); showToast(done, 'success'); await data.reload(); return true; } catch (e) { showToast(message(e), 'error'); return false; } };
  const status = async (r: DbExchanger, to: DbExchanger['status']) => {
    if (!(await confirmAction({ title: to === 'verified' ? `Show ${r.name} to people?` : `Suspend ${r.name}?`, message: to === 'verified' ? 'The app says that NetReward checked it. Do this only after you did.' : 'People no longer see it in the app.', confirmLabel: to === 'verified' ? 'Yes, I checked it' : 'Suspend', danger: to !== 'verified' }))) return;
    await run(() => exchangerApi.update(r.id, { status: to }), to === 'verified' ? 'Shown to people.' : 'Suspended.');
  };
  const remove = async (r: DbExchanger) => { if (await confirmAction({ title: `Delete ${r.name}?`, message: 'It is removed for good. Suspend it to only hide it.', confirmLabel: 'Delete', danger: true }) && await run(() => exchangerApi.delete(r.id), 'Exchanger deleted.')) setOpenId(null); };
  return (
    <div className="space-y-5">
      <PageHead title="Exchangers" sub="Companies outside NetReward where people can exchange NRT. Only checked ones are shown in the app." busy={data.busy} reload={data.reload}><button className={btn.strong} onClick={() => setEdit({ status: 'pending', country: '' })}><Plus size={16} aria-hidden="true" />Add</button></PageHead>
      <Stats ready={!!data.rows} items={[
        { label: 'Shown to people', value: String(n('verified')), pick: () => setPicked({ status: 'verified' }) }, { label: 'Not checked yet', value: String(n('pending')), warn: n('pending') > 0, pick: () => setPicked({ status: 'pending' }) },
        { label: 'Suspended', value: String(n('suspended')), pick: () => setPicked({ status: 'suspended' }) }, { label: 'Countries', value: String(new Set(rows.map(r => r.country)).size) },
      ]} />
      <List data={data} name="Exchangers" id={r => r.id} hint="Name, email or country" picked={picked} setPicked={setPicked} find={r => [r.name, r.email, r.country, r.website_url]}
        filters={[{ key: 'status', label: 'Status', of: r => r.status, names: s => STATUS[s]?.[0] ?? words(s) }, { key: 'country', label: 'Country', of: r => r.country || 'Unknown' }]}
        total={r => count(r.length, 'exchanger')}
        columns={[
          { head: 'Exchanger', sort: r => r.name.toLowerCase(), cell: r => <span className="flex items-center gap-3"><Logo x={r} /><Two top={r.name} under={r.email} /></span> }, { head: 'Status', phone: 'side', sort: r => r.status, cell: r => <Status s={r.status} /> },
          { head: 'Country', sort: r => r.country, cell: r => r.country || '–' }, { head: 'Limit per trade', right: true, sort: r => Number(r.trading_limit), cell: r => (Number(r.trading_limit) ? nrt(r.trading_limit) : 'None') }, { head: 'Added', phone: 'hide', sort: r => r.created_at, cell: r => when(r.created_at) },
        ]}
        open={r => setOpenId(r.id)}
        file={{ name: 'netreward-exchangers', head: ['Name', 'Email', 'Country', 'Website', 'Limit NRT', 'Status', 'Added'], row: r => [r.name, r.email, r.country, r.website_url, Number(r.trading_limit), r.status, r.created_at] }}
        empty="No exchangers yet. Add the first one." />
      <Window open={!!x} close={() => setOpenId(null)} title={x?.name ?? 'Exchanger'}>
        {x && <>
          <div className="flex items-center gap-3"><Logo x={x} /><Status s={x.status} /></div>
          {x.description && <p className="text-sm [overflow-wrap:anywhere]">{x.description}</p>}
          <Facts rows={[['Email', x.email], ['Country', x.country], ['Website', webLink(x.website_url) ? <a className="text-accent-primary inline-flex items-center gap-1" href={webLink(x.website_url)} target="_blank" rel="noopener noreferrer nofollow">{x.website_url}<ExternalLink size={13} aria-hidden="true" /></a> : x.website_url], ['Limit per trade', Number(x.trading_limit) ? nrt(x.trading_limit) : 'None'], ['Label in the app', x.badge], ['Added', when(x.created_at)]]} />
          <div className="flex flex-wrap gap-2">
            {x.status !== 'verified' && <button className={btn.good} onClick={() => status(x, 'verified')}>Show to people</button>}{x.status !== 'suspended' && <button className={btn.bad} onClick={() => status(x, 'suspended')}>Suspend</button>}
            <button className={btn.soft} onClick={() => { setEdit(x); setOpenId(null); }}><Pencil size={16} aria-hidden="true" />Edit</button><button className={`${btn.bad} sm:ml-auto`} onClick={() => remove(x)}><Trash2 size={16} aria-hidden="true" />Delete</button>
          </div>
        </>}
      </Window>
      <Window open={!!edit} close={() => setEdit(null)} title={edit?.id ? `Edit ${edit.name}` : 'Add an exchanger'}>{edit && <Form key={edit.id ?? 'new'} x={edit} close={() => setEdit(null)} save={v => run(() => (edit.id ? exchangerApi.update(edit.id, v) : exchangerApi.create({ volume_24h: 0, rating: 0, status: 'pending', ...v } as Omit<DbExchanger, 'id' | 'created_at'>)), edit.id ? 'Changes saved.' : 'Added. Check it, then show it to people.')} />}</Window>
    </div>
  );
}

function Form({ x, close, save }: { x: Partial<DbExchanger>; close: () => void; save: (v: Partial<DbExchanger>) => Promise<boolean> }) {
  const [f, setF] = useState({ name: x.name ?? '', email: x.email ?? '', country: x.country ?? '', website_url: x.website_url ?? '', description: x.description ?? '', badge: x.badge ?? '', badge_color: x.badge_color ?? '', logo_url: x.logo_url ?? '', limit: x.trading_limit ? String(x.trading_limit) : '' });
  const [error, setError] = useState(''), [busy, setBusy] = useState(''), set = (k: keyof typeof f) => (e: { target: { value: string } }) => { setError(''); setF(o => ({ ...o, [k]: e.target.value })); };
  const upload = async (file?: File) => {
    if (!file) return;
    const ext = ({ 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' } as Record<string, string>)[file.type];
    if (!ext || file.size > 2e6) return setError('Choose a PNG, JPG or WebP picture of at most 2 MB.');
    setBusy('logo');
    const path = `exchanger-logos/${crypto.randomUUID()}.${ext}`, { error: e } = await supabase.storage.from('assets').upload(path, file, { contentType: file.type });
    setBusy('');
    if (e) return setError(message(e));
    setF(o => ({ ...o, logo_url: supabase.storage.from('assets').getPublicUrl(path).data.publicUrl }));
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const limit = f.limit.trim() ? readNumber(f.limit) : 0, link = f.website_url.trim();
    if (f.name.trim().length < 2) return setError('Write the name.');
    if (!f.country) return setError('Choose a country.');
    if (f.email.trim() && !/^\S+@\S+\.\S+$/.test(f.email.trim())) return setError('The email address is not complete.');
    if (!webLink(link)) return setError('Write the whole website address, starting with https://. People open it from the app.');
    if (limit == null) return setError('Write the limit in digits, or leave it empty.');
    setBusy('save');
    const ok = await save({ name: f.name.trim(), email: f.email.trim() || null, country: f.country, website_url: link, description: f.description.trim() || null, badge: f.badge.trim() || null, badge_color: f.badge_color || null, logo_url: f.logo_url || null, trading_limit: limit });
    setBusy(''); if (ok) close();
  };
  const text = (k: keyof typeof f, label: string, more: object = {}) => <div><label className={ui.label} htmlFor={`x-${k}`}>{label}</label><input id={`x-${k}`} className={ui.input} maxLength={200} value={f[k]} onChange={set(k)} {...more} /></div>;
  return <form className="space-y-4" noValidate onSubmit={submit}>
    <div className="flex items-center gap-3"><Logo x={f} /><label className={`${ui.soft} cursor-pointer focus-within:ring-2`}><ImagePlus size={16} aria-hidden="true" />{busy === 'logo' ? 'Uploading' : f.logo_url ? 'Change logo' : 'Add a logo'}<input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={e => { void upload(e.target.files?.[0]); e.target.value = ''; }} /></label></div>
    {text('name', 'Name', { 'data-autofocus': true })}
    <div className="grid sm:grid-cols-2 gap-3">{text('email', 'Email', { type: 'email' })}<div><label className={ui.label} htmlFor="x-country">Country</label><select id="x-country" className={ui.input} value={f.country} onChange={set('country')}><option value="">Choose</option>{f.country && !COUNTRIES.some(c => c.name === f.country) && <option>{f.country}</option>}{COUNTRIES.map(c => <option key={c.code}>{c.name}</option>)}</select></div></div>
    {text('website_url', 'Website', { type: 'url', placeholder: 'https://' })}
    <div><label className={ui.label} htmlFor="x-d">What people read about it</label><textarea id="x-d" rows={3} maxLength={400} className={`${ui.input} py-3`} value={f.description} onChange={set('description')} /></div>
    <div className="grid sm:grid-cols-3 gap-3">{text('limit', 'Limit per trade, NRT', { inputMode: 'decimal' })}{text('badge', 'Label in the app', { maxLength: 20 })}<div><label className={ui.label} htmlFor="x-col">Colour of the label</label><select id="x-col" className={ui.input} value={f.badge_color} onChange={set('badge_color')}>{COLOURS.map(([v, l]) => <option key={l} value={v}>{l}</option>)}</select></div></div>
    {error && <p role="alert" className={`text-sm ${ui.bad}`}>{error}</p>}
    <div className="flex gap-2 justify-end"><button type="button" className={btn.soft} onClick={close}>Cancel</button><button className={btn.strong} disabled={!!busy}>{busy === 'save' ? 'Saving' : 'Save'}</button></div>
  </form>;
}
