import { useNavigate } from 'react-router-dom';
import { List, Stats, Two } from '@/components/admin/list';
import { byIds, count, countryOf, loadAll, sum, useRows } from '@/lib/adminList';
import { supabase } from '@/lib/supabase';
import { nrt, when } from '@/lib/treasury';
import { useCan } from '@/stores/useAdminAccess';

interface Session { merchant_id: string | null; merchant_email: string | null; amount_nrt: number; status: string; expires_at: string | null; created_at: string }
interface Seller { id: string; name: string; email: string; country: string; paid: number; volume: number; open: number; lost: number; last: string }
/** Counted from the payments themselves. The table checkout_integrations has counters too, but nothing ever fills them. */
async function load(): Promise<Seller[]> {
  const rows = await loadAll<Session>((a, b) => supabase.from('scan2pay_sessions').select('merchant_id, merchant_email, amount_nrt, status, expires_at, created_at').order('created_at', { ascending: false }).order('id').range(a, b));
  const who = await byIds<{ id: string; email: string; display_name: string | null; country: string | null }>(rows.map(r => r.merchant_id), ids => supabase.from('users').select('id, email, display_name, country').in('id', ids));
  const by = new Map<string, Seller>();
  for (const r of rows) {
    const p = who.get(r.merchant_id ?? ''), id = r.merchant_id ?? r.merchant_email ?? 'unknown', email = p?.email ?? r.merchant_email ?? '';
    const s = by.get(id) ?? { id, name: p?.display_name || email || 'Deleted account', email, country: countryOf(p?.country), paid: 0, volume: 0, open: 0, lost: 0, last: r.created_at };
    if (r.status === 'completed') { s.paid++; s.volume += Number(r.amount_nrt) || 0; } else if (r.status === 'pending' && (!r.expires_at || +new Date(r.expires_at) > Date.now())) s.open++; else s.lost++;
    by.set(id, s);
  }
  return [...by.values()];
}
const rate = (s: { paid: number; lost: number }) => (s.paid + s.lost ? s.paid / (s.paid + s.lost) : 0);
const percent = (s: { paid: number; lost: number }) => (s.paid + s.lost ? `${Math.round(rate(s) * 100)}%` : 'None yet');

export default function Sellers() {
  const data = useRows(load, ['scan2pay_sessions']), rows = data.rows ?? [], go = useNavigate(), mayUsers = useCan('users');
  const all = { paid: sum(rows, s => s.paid), lost: sum(rows, s => s.lost) };
  return (
    <div className="space-y-5">
      <Stats ready={!!data.rows} items={[{ label: 'Sellers who used the checkout', value: String(rows.length) }, { label: 'Paid to them', value: nrt(sum(rows, s => s.volume)), note: count(all.paid, 'payment') }, { label: 'Paid out of all started', value: percent(all), note: 'Without those still open' }, { label: 'Still open', value: String(sum(rows, s => s.open)) }]} />
      <List data={data} name="Sellers" id={s => s.id} hint="Name or email" find={s => [s.name, s.email]} filters={[{ key: 'c', label: 'Country', of: s => s.country }]}
        total={r => `${count(r.length, 'seller')}, ${nrt(sum(r, s => s.volume))} paid`}
        columns={[
          { head: 'Seller', sort: s => s.name.toLowerCase(), cell: s => <Two top={s.name} under={s.name === s.email ? undefined : s.email} /> }, { head: 'Received', phone: 'side', right: true, sort: s => s.volume, cell: s => <b>{nrt(s.volume)}</b> },
          { head: 'Paid', right: true, sort: s => s.paid, cell: s => s.paid }, { head: 'Not paid', right: true, sort: s => s.lost, cell: s => s.lost }, { head: 'Share paid', right: true, sort: rate, cell: percent }, { head: 'Country', phone: 'hide', cell: s => s.country }, { head: 'Last checkout', sort: s => s.last, cell: s => when(s.last) },
        ]}
        open={mayUsers ? s => go(`/admin/users?q=${encodeURIComponent(s.id.includes('@') ? '' : s.id.slice(0, 8))}`) : undefined} openLabel={() => 'Account'}
        file={{ name: 'netreward-sellers', head: ['Seller', 'Email', 'Country', 'Received NRT', 'Paid', 'Not paid', 'Still open', 'Last checkout'], row: s => [s.name, s.email, s.country, s.volume, s.paid, s.lost, s.open, s.last] }}
        empty="No seller has used the checkout yet." />
    </div>
  );
}
