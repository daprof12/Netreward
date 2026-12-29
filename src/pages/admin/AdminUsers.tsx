import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, Loader2, Pencil, Trash2, UserCheck, UserX } from 'lucide-react';
import { btn, Facts, Kind, List, Note, PageHead, Stats, Tag, Two, Window, type Tone } from '@/components/admin/list';
import { count, countryOf, loadAll, sum, useRows, words } from '@/lib/adminList';
import { confirmAction } from '@/lib/confirm';
import { fetchProviderKeys } from '@/lib/providerKeys';
import { supabase } from '@/lib/supabase';
import { message, nrt, ui, when } from '@/lib/treasury';
import { useCan } from '@/stores/useAdminAccess';
import { useAuthStore } from '@/stores/useAuthStore';
import { useToastStore } from '@/stores/useToastStore';
import { usePageTitle } from '@/hooks/usePageTitle';

const ROLE: Record<string, string> = { user: 'User', sp: 'Service provider', isp: 'Internet provider', store: 'Store', influencer: 'Creator', admin: 'Admin' };
const STATUS: Record<string, [string, Tone]> = { active: ['Active', 'good'], suspended: ['Suspended', 'bad'], blocked: ['Blocked', 'bad'], pending: ['Pending', 'warn'] };
const CHECK: Record<string, [string, Tone]> = { verified: ['Verified', 'good'], pending: ['Waiting for review', 'warn'], rejected: ['Refused', 'bad'], none: ['Not started', 'plain'] };
const CHECKS = [['kyc_user_status', 'Person'], ['kyc_sp_status', 'Service provider'], ['kyc_isp_status', 'Internet provider'], ['kyc_store_status', 'Store']] as const;
const ACCESS = [['is_sp', 'Service provider'], ['is_isp', 'Internet provider'], ['is_store', 'Store'], ['is_influencer', 'Creator']] as const;

type CheckKey = (typeof CHECKS)[number][0];
type AccessKey = (typeof ACCESS)[number][0];
type Person = Record<CheckKey, string> & Record<AccessKey, boolean> & {
  id: string; email: string; display_name: string; role: string; active_role: string; avatar_url: string | null; country: string; phone: string | null; status: string; created_at: string;
  balance: number; devices: number; invited: number; bonus: number;
};
/** The most telling result of the four checks. */
const checkOf = (u: Person) => ['pending', 'verified', 'rejected'].find(s => CHECKS.some(([k]) => u[k] === s)) ?? 'none';
const partner = (u: Person) => (u.is_sp && u.kyc_sp_status === 'verified') || (u.is_isp && u.kyc_isp_status === 'verified') || (u.is_store && u.kyc_store_status === 'verified');

async function load(): Promise<Person[]> {
  const rows = await loadAll<any>((a, b) => supabase.from('users').select('*, wallets(nrt_balance), devices(id), referrals:referrals!referrer_id(reward_nrt)').order('created_at', { ascending: false }).order('id').range(a, b));
  return rows.map(u => {
    const invited = Array.isArray(u.referrals) ? u.referrals : [], wallet = Array.isArray(u.wallets) ? u.wallets[0] : u.wallets;
    return {
      ...u, email: u.email ?? '', display_name: u.display_name || u.email?.split('@')[0] || 'No name', active_role: u.active_role || u.role, status: u.status || 'active', country: countryOf(u.country),
      ...Object.fromEntries(CHECKS.map(([k]) => [k, u[k] || 'none'])), ...Object.fromEntries(ACCESS.map(([k]) => [k, !!u[k]])),
      balance: Number(wallet?.nrt_balance) || 0, devices: u.devices?.length ?? 0, invited: invited.length, bonus: sum(invited, (r: any) => r.reward_nrt),
    };
  });
}

const Face = ({ u, big }: { u: Person; big?: boolean }) => <span className={`${big ? 'w-12 h-12 text-lg' : 'w-9 h-9 text-sm'} rounded-full shrink-0 overflow-hidden bg-bg-secondary border border-glass-border flex items-center justify-center font-bold`} aria-hidden="true">{u.avatar_url ? <img src={u.avatar_url} alt="" className="w-full h-full object-cover" /> : u.display_name[0]?.toUpperCase()}</span>;
const Status = ({ s }: { s: string }) => { const [l, t] = STATUS[s] ?? [words(s), 'plain' as Tone]; return <Tag tone={t}>{l}</Tag>; };
const Check = ({ s }: { s: string }) => { const [l, t] = CHECK[s] ?? [words(s), 'plain' as Tone]; return <Tag tone={t}>{l}</Tag>; };

export default function AdminUsers() {
  usePageTitle('Admin — Users');
  const owner = useCan('owner'), me = useAuthStore(s => s.user?.id);
  const { showToast } = useToastStore();
  const data = useRows(load, ['users']);
  const rows = data.rows ?? [];
  const [params] = useSearchParams();
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [openId, setOpenId] = useState<string | null>(null), [edit, setEdit] = useState<Person | null>(null);
  const shown = rows.find(u => u.id === openId) ?? null;
  /** Admin accounts belong to the Owners. Nobody blocks or deletes their own account here. */
  const mayChange = (u: Person) => owner || u.role !== 'admin';

  const change = async (u: Person, updates: Partial<Person>, done: string) => {
    const { data: hit, error } = await supabase.from('users').update(updates).eq('id', u.id).select('id');
    if (error || !hit?.length) { showToast(error?.message || 'Nothing was changed. Refresh the page and try again.', 'error'); return false; }
    showToast(done, 'success'); void data.reload(); return true;
  };
  const suspend = async (u: Person) => {
    if (await confirmAction({ title: 'Suspend this person?', message: `${u.email} is signed out and cannot sign in or move NRT until you activate the account again.`, confirmLabel: 'Suspend', danger: true })) await change(u, { status: 'suspended' }, 'Account suspended.');
  };
  const remove = async (u: Person) => {
    if (!(await confirmAction({ title: 'Delete this person?', message: `The name, email and login of ${u.email} are removed for good. Payment records stay, without the name.${u.balance > 0 ? ` This account still holds ${nrt(u.balance)}.` : ''}`, confirmLabel: 'Delete for good', typeToConfirm: 'DELETE', danger: true }))) return;
    const { error } = await supabase.rpc('delete_user_data', { p_user_id: u.id });
    if (error) return showToast(message(error), 'error');
    setOpenId(null); showToast('Account deleted.', 'success'); void data.reload();
  };

  const week = rows.filter(u => Date.now() - +new Date(u.created_at) < 7 * 864e5).length;
  return (
    <div className="space-y-5">
      <PageHead title="User Management" sub="Everyone with an account: what they may do, what they hold and whether they are verified." busy={data.busy} reload={data.reload} />
      <Stats ready={!!data.rows} items={[
        { label: 'All accounts', value: rows.length.toLocaleString('en-US'), note: `${week} new in 7 days`, pick: () => setPicked({}) },
        { label: 'Verified partners', value: rows.filter(partner).length.toLocaleString('en-US'), note: 'Providers and stores' },
        { label: 'Waiting for an identity check', value: rows.filter(u => checkOf(u) === 'pending').length.toLocaleString('en-US'), warn: rows.some(u => checkOf(u) === 'pending'), note: 'Press to see them', pick: () => setPicked({ check: 'pending' }) },
        { label: 'Suspended or blocked', value: rows.filter(u => ['suspended', 'blocked'].includes(u.status)).length.toLocaleString('en-US'), note: 'Cannot sign in', pick: () => setPicked({ status: 'suspended' }) },
      ]} />
      <List data={data} name="Accounts" id={u => u.id} hint="Name, email, phone or country" start={params.get('q') ?? ''} picked={picked} setPicked={setPicked}
        find={u => [u.display_name, u.email, u.phone, u.country]} ids={u => [u.id]} date={u => u.created_at}
        filters={[
          { key: 'role', label: 'Account type', of: u => u.role, names: ROLE, order: Object.keys(ROLE) },
          { key: 'status', label: 'Status', of: u => (u.status === 'blocked' ? 'suspended' : u.status), names: s => STATUS[s]?.[0] ?? words(s) },
          { key: 'check', label: 'Identity check', of: checkOf, names: s => CHECK[s]?.[0] ?? words(s), order: ['pending', 'verified', 'rejected', 'none'] },
          { key: 'country', label: 'Country', of: u => u.country },
        ]}
        total={r => `${count(r.length, 'account')}, holding ${nrt(sum(r, u => u.balance))}`}
        columns={[
          { head: 'Person', sort: u => u.display_name.toLowerCase(), cell: u => <span className="flex items-center gap-3 min-w-0"><Face u={u} /><Two top={u.display_name} under={u.email} /></span> },
          { head: 'Status', phone: 'side', sort: u => u.status, cell: u => <Status s={u.status} /> },
          { head: 'Account type', sort: u => u.role, cell: u => <Kind>{ROLE[u.role] ?? words(u.role)}</Kind> },
          { head: 'Identity', sort: checkOf, cell: u => <Check s={checkOf(u)} /> },
          { head: 'Country', sort: u => u.country, cell: u => u.country },
          { head: 'Holds', right: true, sort: u => u.balance, cell: u => <b>{nrt(u.balance)}</b> },
          { head: 'Joined', phone: 'hide', sort: u => u.created_at, cell: u => <span className="whitespace-nowrap">{when(u.created_at)}</span> },
        ]}
        open={u => setOpenId(u.id)}
        file={{ name: 'netreward-users', head: ['Name', 'Email', 'Phone', 'Country', 'Type', 'Status', 'Identity', 'NRT', 'Devices', 'Invited', 'Invite bonus NRT', 'Joined'], row: u => [u.display_name, u.email, u.phone, u.country, ROLE[u.role] ?? u.role, u.status, checkOf(u), u.balance, u.devices, u.invited, u.bonus, u.created_at] }}
        empty="No accounts yet." />

      <Window open={!!shown} close={() => setOpenId(null)} title={shown?.display_name ?? 'Account'} wide>
        {shown && <>
          <div className="flex flex-wrap items-center gap-3"><Face u={shown} big /><div className="min-w-0 flex-1"><p className="text-sm text-text-secondary [overflow-wrap:anywhere]">{shown.email}</p><p className="flex flex-wrap gap-x-4 gap-y-1 mt-1"><Kind>{ROLE[shown.role] ?? words(shown.role)}</Kind><Status s={shown.status} /></p></div></div>
          <Stats ready items={[{ label: 'Holds', value: nrt(shown.balance) }, { label: 'Devices', value: String(shown.devices) }, { label: 'Invited', value: String(shown.invited) }, { label: 'Invite bonus', value: nrt(shown.bonus) }]} />
          <section><h3 className="font-bold mb-2">Identity checks</h3><dl className="grid sm:grid-cols-2 gap-2">{CHECKS.map(([k, l]) => <div key={k} className="flex justify-between items-center gap-3 border border-glass-border rounded-xl px-3.5 py-2.5 text-sm"><dt>{l}</dt><dd><Check s={shown[k]} /></dd></div>)}</dl></section>
          <Facts rows={[
            ['Uses the app as', ROLE[shown.active_role] ?? words(shown.active_role)], ['May also act as', ACCESS.filter(([k]) => shown[k]).map(([, l]) => l).join(', ')],
            ['Country', shown.country], ['Phone', shown.phone], ['Joined', when(shown.created_at)], ['Account ID', shown.id.slice(0, 8).toUpperCase(), shown.id],
          ]} />
          <Keys u={shown} />
          {mayChange(shown) ? <div className="flex flex-wrap gap-2">
            <button className={btn.strong} onClick={() => { setEdit(shown); setOpenId(null); }}><Pencil size={16} aria-hidden="true" />Edit</button>
            {shown.id !== me && (shown.status === 'active' ? <button className={btn.bad} onClick={() => suspend(shown)}><UserX size={16} aria-hidden="true" />Suspend</button> : <button className={btn.good} onClick={() => change(shown, { status: 'active' }, 'Account is active again.')}><UserCheck size={16} aria-hidden="true" />Activate</button>)}
            {shown.id !== me && <button className={`${btn.bad} sm:ml-auto`} onClick={() => remove(shown)}><Trash2 size={16} aria-hidden="true" />Delete</button>}
          </div> : <Note tone="plain">Only an Owner can change an admin account.</Note>}
        </>}
      </Window>
      <Window open={!!edit} close={() => setEdit(null)} title={`Edit ${edit?.display_name ?? ''}`}>{edit && <Edit key={edit.id} u={edit} own={edit.id === me} save={x => change(edit, x, 'Changes saved.')} close={() => setEdit(null)} />}</Window>
    </div>
  );
}

/** Services and networks of a provider. Keys stay hidden until someone asks to see one. */
function Keys({ u }: { u: Person }) {
  const mayServices = useCan('services'), mayNetworks = useCan('networks');
  const sp = u.is_sp && mayServices, isp = u.is_isp && mayNetworks;
  const [items, setItems] = useState<{ id: string; name: string; kind: string; ok: boolean; key?: string }[] | null>(null);
  const [error, setError] = useState(''), [seen, setSeen] = useState('');
  useEffect(() => {
    if (!sp && !isp) return;
    let on = true;
    (async () => {
      const read = async (kind: string, table: string, col: string, profile: string) => {
        const p = await supabase.from(profile).select('id').eq('user_id', u.id).maybeSingle();
        if (p.error) throw p.error;
        if (!p.data) return [];
        const r = await supabase.from(table).select('id, name, verified').eq(col, p.data.id).order('created_at', { ascending: false });
        if (r.error) throw r.error;
        return r.data.map(x => ({ id: x.id as string, name: x.name as string, kind, ok: !!x.verified }));
      };
      const [keys, a, b] = await Promise.all([fetchProviderKeys(), sp ? read('Service', 'services', 'sp_id', 'sp_profiles') : [], isp ? read('Network', 'networks', 'isp_id', 'isp_profiles') : []]);
      if (on) setItems([...a, ...b].map(x => ({ ...x, key: keys.get(x.id) })));
    })().catch(e => { if (on) setError(message(e)); });
    return () => { on = false; };
  }, [u.id, sp, isp]);
  if (!sp && !isp) return null;
  return (
    <section><h3 className="font-bold mb-2">Services and networks</h3>
      {error ? <p role="alert" className={`text-sm ${ui.bad}`}>{error}</p> : !items ? <Loader2 className="animate-spin text-text-secondary" size={18} /> : !items.length ? <p className="text-sm text-text-secondary">None yet.</p>
        : <ul className="space-y-2">{items.map(x => <li key={x.id} className="border border-glass-border rounded-xl px-3.5 py-2.5 text-sm">
          <div className="flex justify-between items-center gap-3"><Two top={x.name} under={x.kind} /><Tag tone={x.ok ? 'good' : 'warn'}>{x.ok ? 'Approved' : 'Not approved'}</Tag></div>
          {x.key && <div className="flex items-center gap-2 mt-2"><code className="flex-1 min-w-0 text-xs break-all">{seen === x.id ? x.key : 'API key hidden'}</code><button className={`${ui.soft} !min-h-10 !px-3`} onClick={() => setSeen(s => (s === x.id ? '' : x.id))}>{seen === x.id ? <EyeOff size={15} /> : <Eye size={15} />}{seen === x.id ? 'Hide' : 'Show'}</button></div>}
        </li>)}</ul>}
    </section>
  );
}

function Edit({ u, own, save, close }: { u: Person; own: boolean; save: (x: Partial<Person>) => Promise<boolean>; close: () => void }) {
  const owner = useCan('owner'), review = useCan('kyc');
  const [f, setF] = useState(u), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  // Only what was changed is sent, so a change made elsewhere in the meantime is not undone.
  const changed = useMemo(() => Object.fromEntries((['display_name', 'role', 'active_role', 'status', ...CHECKS.map(c => c[0]), ...ACCESS.map(a => a[0])] as (keyof Person)[]).filter(k => f[k] !== u[k]).map(k => [k, f[k]])) as Partial<Person>, [f, u]);
  const roles = Object.keys(ROLE).filter(r => owner || r !== 'admin');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (f.display_name.trim().length < 2) return setError('The name needs at least 2 letters.');
    if (!Object.keys(changed).length) return close();
    if (changed.role === 'admin' && !(await confirmAction({ title: 'Make this person an admin?', message: `${u.email} can open the admin area. What they may do there is set under Admin roles.`, confirmLabel: 'Make admin', danger: true }))) return;
    if (changed.status && changed.status !== 'active' && !(await confirmAction({ title: 'Lock this account?', message: `${u.email} is signed out and cannot sign in or move NRT until you activate the account again.`, confirmLabel: 'Lock account', danger: true }))) return;
    setBusy(true); const ok = await save(changed.display_name ? { ...changed, display_name: changed.display_name.trim() } : changed); setBusy(false);
    if (ok) close();
  };
  const pick = (k: keyof Person, label: string, options: [string, string][], off?: boolean) => <div><label className={ui.label} htmlFor={`u-${k}`}>{label}</label><select id={`u-${k}`} disabled={off} className={ui.input} value={String(f[k])} onChange={e => setF({ ...f, [k]: e.target.value })}>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>;
  const checks = Object.entries(CHECK).map(([k, [l]]) => [k, l] as [string, string]);
  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div><label className={ui.label} htmlFor="u-name">Name</label><input id="u-name" maxLength={60} className={ui.input} value={f.display_name} onChange={e => setF({ ...f, display_name: e.target.value })} /></div>
      <div className="grid sm:grid-cols-2 gap-3">
        {pick('role', 'Account type', roles.map(r => [r, ROLE[r]]), own)}
        {pick('active_role', 'Uses the app as', roles.map(r => [r, ROLE[r]]))}
        {pick('status', 'Status', [...new Set(['active', 'suspended', 'pending', u.status])].map(s => [s, STATUS[s]?.[0] ?? words(s)]), own)}
      </div>
      <fieldset><legend className={ui.label}>May also act as</legend><div className="grid sm:grid-cols-2 gap-x-3">{ACCESS.map(([k, l]) => <label key={k} className="flex items-center gap-3 min-h-11 text-sm cursor-pointer"><input type="checkbox" className="w-5 h-5 accent-emerald-600" checked={f[k]} onChange={e => setF({ ...f, [k]: e.target.checked })} />{l}</label>)}</div></fieldset>
      <fieldset><legend className={ui.label}>Identity checks</legend>{review ? <p className="text-xs text-text-secondary mb-2">Use KYC Review to decide a request. A change here skips the documents and tells nobody.</p> : <p className="text-xs text-text-secondary mb-2">Your role does not include identity checks.</p>}<div className="grid sm:grid-cols-2 gap-3">{CHECKS.map(([k, l]) => <div key={k}>{pick(k, l, checks, !review)}</div>)}</div></fieldset>
      {error && <p role="alert" className={`text-sm ${ui.bad}`}>{error}</p>}
      <div className="flex gap-2 justify-end"><button type="button" className={btn.soft} onClick={close}>Cancel</button><button className={btn.strong} disabled={busy}>{busy ? 'Saving' : 'Save'}</button></div>
    </form>
  );
}
