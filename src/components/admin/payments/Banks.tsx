import { useState, type FormEvent } from 'react';
import { Pencil, Plus, Power, Trash2 } from 'lucide-react';
import { btn, List, Stats, Tag, Window } from '@/components/admin/list';
import { count, loadAll, useRows } from '@/lib/adminList';
import { confirmAction } from '@/lib/confirm';
import { COUNTRIES } from '@/lib/countries';
import { supabase } from '@/lib/supabase';
import { message, ui, when } from '@/lib/treasury';
import { useToastStore } from '@/stores/useToastStore';

interface Bank { id: string; name: string; country: string; status: string; created_at: string }
const load = () => loadAll<Bank>((a, b) => supabase.from('local_banks').select('id, name, country, status, created_at').order('country').order('name').order('id').range(a, b));

/** The banks people can choose for their payment accounts. */
export default function Banks() {
  const { showToast } = useToastStore();
  const data = useRows(load), rows = data.rows ?? [], [edit, setEdit] = useState<Partial<Bank> | null>(null);
  const run = async (what: PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>, done: string) => {
    const { data: hit, error } = await what;
    if (error || !hit?.length) { showToast(error?.message || 'Nothing was changed. Refresh the page and try again.', 'error'); return false; }
    showToast(done, 'success'); await data.reload(); return true;
  };
  const flip = (b: Bank) => run(supabase.from('local_banks').update({ status: b.status === 'active' ? 'inactive' : 'active' }).eq('id', b.id).select('id'), b.status === 'active' ? `${b.name} is hidden.` : `${b.name} can be chosen.`);
  const remove = async (b: Bank) => { if (await confirmAction({ title: `Delete ${b.name}?`, message: 'People can no longer choose it. Accounts that already use it stay as they are.', confirmLabel: 'Delete', danger: true })) await run(supabase.from('local_banks').delete().eq('id', b.id).select('id'), 'Bank deleted.'); };
  return (
    <div className="space-y-5">
      <Stats ready={!!data.rows} items={[{ label: 'Can be chosen', value: String(rows.filter(b => b.status === 'active').length) }, { label: 'Hidden', value: String(rows.filter(b => b.status !== 'active').length) }, { label: 'Countries', value: String(new Set(rows.map(b => b.country)).size) }]} />
      <div className="flex justify-end"><button className={btn.strong} onClick={() => setEdit({ name: '', country: 'Nigeria', status: 'active' })}><Plus size={16} aria-hidden="true" />Add a bank</button></div>
      <List data={data} name="Banks" id={b => b.id} hint="Bank or country" find={b => [b.name, b.country]}
        filters={[{ key: 'country', label: 'Country', of: b => b.country }, { key: 'status', label: 'Status', of: b => b.status, names: { active: 'Can be chosen', inactive: 'Hidden' } }]}
        total={r => count(r.length, 'bank')}
        columns={[{ head: 'Bank', sort: b => b.name.toLowerCase(), cell: b => <b>{b.name}</b> }, { head: 'Status', phone: 'side', cell: b => <Tag tone={b.status === 'active' ? 'good' : 'plain'}>{b.status === 'active' ? 'Can be chosen' : 'Hidden'}</Tag> }, { head: 'Country', sort: b => b.country, cell: b => b.country }, { head: 'Added', phone: 'hide', sort: b => b.created_at, cell: b => when(b.created_at) }]}
        actions={b => <><button className={`${ui.soft} !min-h-10 !px-3`} onClick={() => flip(b)}><Power size={15} aria-hidden="true" />{b.status === 'active' ? 'Hide' : 'Show'}</button><button className={`${ui.soft} !min-h-10 !px-3`} aria-label={`Edit ${b.name}`} onClick={() => setEdit(b)}><Pencil size={15} /></button><button className={`${btn.bad} !min-h-10 !px-3`} aria-label={`Delete ${b.name}`} onClick={() => remove(b)}><Trash2 size={15} /></button></>}
        file={{ name: 'netreward-banks', head: ['Bank', 'Country', 'Status', 'Added'], row: b => [b.name, b.country, b.status, b.created_at] }} empty="No banks yet. Add the first one." />
      <Window open={!!edit} close={() => setEdit(null)} title={edit?.id ? 'Edit bank' : 'Add a bank'}>{edit && <Form key={edit.id ?? 'new'} bank={edit} all={rows} close={() => setEdit(null)} save={run} />}</Window>
    </div>
  );
}

function Form({ bank, all, close, save }: { bank: Partial<Bank>; all: Bank[]; close: () => void; save: (w: PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>, done: string) => Promise<boolean> }) {
  const [name, setName] = useState(bank.name ?? ''), [country, setCountry] = useState(bank.country ?? ''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const n = name.trim();
    if (n.length < 2) return setError('Write the name of the bank.');
    if (!country) return setError('Choose a country.');
    if (all.some(b => b.id !== bank.id && b.country === country && b.name.toLowerCase() === n.toLowerCase())) return setError(`${n} is already in the list for ${country}.`);
    setBusy(true);
    try { if (await save(bank.id ? supabase.from('local_banks').update({ name: n, country }).eq('id', bank.id).select('id') : supabase.from('local_banks').insert({ name: n, country, status: 'active' }).select('id'), 'Bank saved.')) close(); }
    catch (x) { setError(message(x)); } finally { setBusy(false); }
  };
  return <form className="space-y-4" noValidate onSubmit={submit}>
    <div><label className={ui.label} htmlFor="b-name">Name</label><input id="b-name" data-autofocus maxLength={80} className={ui.input} value={name} onChange={e => { setName(e.target.value); setError(''); }} /></div>
    <div><label className={ui.label} htmlFor="b-country">Country</label><select id="b-country" className={ui.input} value={country} onChange={e => setCountry(e.target.value)}>{country && !COUNTRIES.some(c => c.name === country) && <option>{country}</option>}{COUNTRIES.map(c => <option key={c.code}>{c.name}</option>)}</select></div>
    {error && <p role="alert" className={`text-sm ${ui.bad}`}>{error}</p>}
    <div className="flex gap-2 justify-end"><button type="button" className={btn.soft} onClick={close}>Cancel</button><button className={btn.strong} disabled={busy}>{busy ? 'Saving' : 'Save'}</button></div>
  </form>;
}
