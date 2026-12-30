import { useState, type FormEvent } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { btn, Kind, List, Note, Stats, Tag, Two, Window } from '@/components/admin/list';
import { byIds, count, loadAll, sum, useRows, words } from '@/lib/adminList';
import { confirmAction } from '@/lib/confirm';
import { COUNTRIES } from '@/lib/countries';
import { countryName } from '@/lib/countryName';
import { readableId } from '@/lib/readableId';
import { supabase } from '@/lib/supabase';
import { nrt, readNumber, ui, when } from '@/lib/treasury';
import { useToastStore } from '@/stores/useToastStore';

interface Rate { id: string; country_code: string; country_name: string | null; tax_percentage: number; tax_label: string | null; is_active: boolean }
interface Taken { id: string; user_id: string; transaction_id: string | null; country_code: string | null; gross_amount: number; tax_amount: number; net_amount: number; tax_rate_applied: number; tax_label: string | null; tax_category: string | null; created_at: string; mail?: string }
const loadRates = () => loadAll<Rate>((a, b) => supabase.from('country_tax_rates').select('id, country_code, country_name, tax_percentage, tax_label, is_active').order('country_code').range(a, b));
const loadTaken = async (): Promise<Taken[]> => {
  const rows = await loadAll<Taken>((a, b) => supabase.from('tax_deductions').select('id, user_id, transaction_id, country_code, gross_amount, tax_amount, net_amount, tax_rate_applied, tax_label, tax_category, created_at').order('created_at', { ascending: false }).order('id').range(a, b));
  const who = await byIds<{ id: string; email: string }>(rows.map(r => r.user_id), ids => supabase.from('users').select('id, email').in('id', ids)).catch(() => new Map());
  return rows.map(r => ({ ...r, mail: who.get(r.user_id)?.email }));
};
const place = (r: { country_code: string | null; country_name?: string | null }) => r.country_name || countryName(r.country_code ?? '') || 'Unknown';

/** Tax rates per country, and every tax that was taken. */
export default function Taxes() {
  const { showToast } = useToastStore();
  const rates = useRows(loadRates), taken = useRows(loadTaken), [edit, setEdit] = useState<Partial<Rate> | null>(null);
  const rows = rates.rows ?? [], year = (taken.rows ?? []).filter(t => new Date(t.created_at).getFullYear() === new Date().getFullYear());
  const remove = async (r: Rate) => {
    if (!(await confirmAction({ title: `Delete the tax rate for ${place(r)}?`, message: 'New payments there are no longer taxed. Taxes already taken stay in the list below.', confirmLabel: 'Delete', danger: true }))) return;
    const { data, error } = await supabase.from('country_tax_rates').delete().eq('id', r.id).select('id');
    showToast(error?.message || (data?.length ? 'Tax rate deleted.' : 'Nothing was changed. Refresh the page and try again.'), error || !data?.length ? 'error' : 'success'); await rates.reload();
  };
  return (
    <div className="space-y-5">
      <Stats ready={!!rates.rows && !!taken.rows} items={[{ label: 'Countries with a tax', value: String(rows.filter(r => r.is_active && Number(r.tax_percentage) > 0).length) }, { label: 'Switched off', value: String(rows.filter(r => !r.is_active).length) }, { label: `Taken in ${new Date().getFullYear()}`, value: nrt(sum(year, t => t.tax_amount)), note: count(year.length, 'time') }, { label: 'Taken in total', value: nrt(sum(taken.rows ?? [], t => t.tax_amount)) }]} />
      <Note tone="plain">The tax is added to the price when someone in the country buys NRT. Ask a tax adviser which rate you have to use.</Note>
      <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-bold">Tax rates</h2><button className={btn.strong} onClick={() => setEdit({ country_code: '', tax_percentage: 0, tax_label: 'VAT', is_active: true })}><Plus size={16} aria-hidden="true" />Add a tax rate</button></div>
      <List data={rates} name="Tax rates" id={r => r.id} hint="Country or code" find={r => [r.country_code, place(r), r.tax_label]}
        columns={[
          { head: 'Country', sort: place, cell: r => <Two top={place(r)} under={r.country_code} /> }, { head: 'Status', phone: 'side', cell: r => <Tag tone={r.is_active ? 'good' : 'plain'}>{r.is_active ? 'On' : 'Off'}</Tag> },
          { head: 'Name of the tax', cell: r => r.tax_label || 'Tax' }, { head: 'Rate', right: true, sort: r => Number(r.tax_percentage), cell: r => <b>{Number(r.tax_percentage)}%</b> },
        ]}
        actions={r => <><button className={`${ui.soft} !min-h-10 !px-3`} onClick={() => setEdit(r)}><Pencil size={15} aria-hidden="true" />Edit</button><button className={`${btn.bad} !min-h-10 !px-3`} aria-label={`Delete the tax rate for ${place(r)}`} onClick={() => remove(r)}><Trash2 size={15} /></button></>}
        empty="No tax rates yet, so no tax is taken." />
      <h2 className="font-bold">Taxes taken</h2>
      <List data={taken} name="Taxes taken" id={t => t.id} hint="Email or transaction number" date={t => t.created_at} find={t => [t.mail]} ids={t => [t.transaction_id]}
        filters={[{ key: 'c', label: 'Country of the tax', flag: true, of: t => t.country_code || 'Unknown', names: v => countryName(v.toUpperCase()) }, { key: 'y', label: 'Year', of: t => String(new Date(t.created_at).getFullYear()) }, { key: 'k', label: 'Taken from', of: t => t.tax_category || 'reward', names: words }]}
        total={r => `${count(r.length, 'time')}, ${nrt(sum(r, t => t.tax_amount))} tax on ${nrt(sum(r, t => t.gross_amount))}`}
        columns={[
          { head: 'Person', cell: t => <Two top={t.mail || 'Deleted account'} under={t.transaction_id ? readableId('TXN', t.transaction_id) : undefined} /> }, { head: 'Country', phone: 'side', cell: t => <Kind>{countryName((t.country_code ?? '').toUpperCase()) || 'Unknown'}</Kind> },
          { head: 'Before tax', right: true, sort: t => Number(t.gross_amount), cell: t => nrt(t.gross_amount) }, { head: 'Tax', right: true, sort: t => Number(t.tax_amount), cell: t => <Two top={nrt(t.tax_amount)} under={`${Number(t.tax_rate_applied)}% ${t.tax_label ?? ''}`} /> }, { head: 'Date', sort: t => t.created_at, cell: t => when(t.created_at) },
        ]}
        file={{ name: 'netreward-taxes', head: ['Date', 'Transaction', 'Email', 'Country', 'Tax name', 'Rate %', 'Before tax NRT', 'Tax NRT', 'After tax NRT'], row: t => [t.created_at, readableId('TXN', t.transaction_id), t.mail, t.country_code, t.tax_label, Number(t.tax_rate_applied), Number(t.gross_amount), Number(t.tax_amount), Number(t.net_amount)] }}
        empty="No tax has been taken yet." />
      <Window open={!!edit} close={() => setEdit(null)} title={edit?.id ? `Tax in ${place(edit as Rate)}` : 'Add a tax rate'}>{edit && <Form key={edit.id ?? 'new'} rate={edit} all={rows} close={() => setEdit(null)} saved={() => { setEdit(null); showToast('Tax rate saved.', 'success'); void rates.reload(); }} />}</Window>
    </div>
  );
}

function Form({ rate, all, close, saved }: { rate: Partial<Rate>; all: Rate[]; close: () => void; saved: () => void }) {
  const [code, setCode] = useState(rate.country_code ?? ''), [pct, setPct] = useState(rate.id ? String(rate.tax_percentage) : ''), [label, setLabel] = useState(rate.tax_label ?? 'VAT'), [on, setOn] = useState(rate.is_active !== false), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const v = readNumber(pct);
    if (!code) return setError('Choose a country.');
    if (!rate.id && all.some(r => r.country_code === code)) return setError('This country already has a tax rate. Edit that one.');
    if (v == null || v > 50) return setError('Write a rate from 0 to 50, for example 7.5.');
    if (!label.trim()) return setError('Write the name of the tax, for example VAT.');
    setBusy(true);
    const row = { tax_percentage: v, tax_label: label.trim(), is_active: on, updated_at: new Date().toISOString() };
    const { data, error: x } = await (rate.id ? supabase.from('country_tax_rates').update(row).eq('id', rate.id).select('id') : supabase.from('country_tax_rates').insert({ ...row, country_code: code, country_name: countryName(code) }).select('id'));
    setBusy(false);
    if (x || !data?.length) return setError(x?.message || 'Nothing was changed. Refresh the page and try again.');
    saved();
  };
  return <form className="space-y-4" noValidate onSubmit={submit}>
    {!rate.id && <div><label className={ui.label} htmlFor="x-c">Country</label><select id="x-c" className={ui.input} value={code} onChange={e => { setCode(e.target.value); setError(''); }}><option value="">Choose</option>{COUNTRIES.map(c => <option key={c.code} value={c.code}>{c.name}</option>)}</select></div>}
    <div className="grid grid-cols-2 gap-3"><div><label className={ui.label} htmlFor="x-p">Rate in percent</label><input id="x-p" inputMode="decimal" className={ui.input} value={pct} onChange={e => { setPct(e.target.value); setError(''); }} /></div><div><label className={ui.label} htmlFor="x-l">Name of the tax</label><input id="x-l" maxLength={30} className={ui.input} value={label} onChange={e => setLabel(e.target.value)} /></div></div>
    <label className="flex items-center gap-3 min-h-11 text-sm cursor-pointer"><input type="checkbox" className="w-5 h-5 accent-emerald-600" checked={on} onChange={e => setOn(e.target.checked)} />Use this rate now</label>
    {error && <p role="alert" className={`text-sm ${ui.bad}`}>{error}</p>}
    <div className="flex gap-2 justify-end"><button type="button" className={btn.soft} onClick={close}>Cancel</button><button className={btn.strong} disabled={busy}>{busy ? 'Saving' : 'Save'}</button></div>
  </form>;
}
