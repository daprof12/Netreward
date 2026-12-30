import { useState } from 'react';
import { Flag } from 'lucide-react';
import { Facts, Kind, List, Note, PageHead, Stats, Tag, Two, Window, type Tone } from '@/components/admin/list';
import { byIds, count, countryOf, loadAll, sum, useRows, words } from '@/lib/adminList';
import { readableId, readableText } from '@/lib/readableId';
import { supabase } from '@/lib/supabase';
import { dollars, nrt, when } from '@/lib/treasury';
import { useSystemStore } from '@/stores/useSystemStore';
import { usePageTitle } from '@/hooks/usePageTitle';

interface Session { id: string; merchant_id: string | null; merchant_email: string | null; merchant_country: string | null; paid_by: string | null; payer_email: string | null; amount_nrt: number; description: string | null; status: string; is_subscription: boolean | null; billing_interval: string | null; is_reported: boolean | null; transaction_id: string | null; created_at: string; paid_at: string | null; expires_at: string | null; seller?: Person; payer?: Person }
interface Person { id: string; email: string; display_name: string | null; country: string | null }
const STATUS: Record<string, [string, Tone]> = { completed: ['Paid', 'good'], pending: ['Not paid yet', 'warn'], expired: ['Expired', 'plain'], failed: ['Failed', 'bad'], cancelled: ['Cancelled', 'plain'] };
/** An open request that is past its time can no longer be paid, but keeps the word "pending" in the database. */
const state = (s: Session) => (s.status === 'pending' && s.expires_at && +new Date(s.expires_at) < Date.now() ? 'expired' : s.status);
async function load(): Promise<Session[]> {
  const rows = await loadAll<Session>((a, b) => supabase.from('scan2pay_sessions').select('id, merchant_id, merchant_email, merchant_country, paid_by, payer_email, amount_nrt, description, status, is_subscription, billing_interval, is_reported, transaction_id, created_at, paid_at, expires_at').order('created_at', { ascending: false }).order('id').range(a, b));
  const by = await byIds<Person>(rows.flatMap(s => [s.merchant_id, s.paid_by]), ids => supabase.from('users').select('id, email, display_name, country').in('id', ids));
  return rows.map(s => ({ ...s, seller: by.get(s.merchant_id ?? ''), payer: by.get(s.paid_by ?? '') }));
}
const seller = (s: Session) => s.seller?.display_name || s.seller?.email || s.merchant_email || 'Unknown';
const payer = (s: Session) => s.payer?.display_name || s.payer?.email || s.payer_email || (s.status === 'completed' ? 'Deleted account' : 'Nobody yet');
const country = (s: Session) => countryOf(s.seller?.country ?? s.merchant_country);
const Status = ({ s }: { s: Session }) => { const k = state(s), [l, t] = STATUS[k] ?? [words(k), 'plain' as Tone]; return <Tag tone={t}>{l}</Tag>; };

export default function AdminCheckout() {
  usePageTitle('Admin — Checkout');
  const price = useSystemStore(s => s.settings.nrtUsdValue), data = useRows(load, ['scan2pay_sessions']);
  const rows = data.rows ?? [], paid = rows.filter(s => s.status === 'completed'), month = paid.filter(s => Date.now() - +new Date(s.paid_at ?? s.created_at) < 30 * 864e5), closed = rows.filter(s => state(s) !== 'pending');
  const [picked, setPicked] = useState<Record<string, string>>({}), [s, setS] = useState<Session | null>(null);
  return (
    <div className="space-y-5">
      <PageHead title="Checkout (SP Platform)" sub="Payments in NRT to service providers and stores, by link, QR code or subscription." busy={data.busy} reload={data.reload} />
      <Stats ready={!!data.rows} items={[
        { label: 'Paid in 30 days', value: nrt(sum(month, x => x.amount_nrt)), note: `${count(month.length, 'payment')}, about ${dollars(sum(month, x => x.amount_nrt) * price)} at today's price` },
        { label: 'Paid in total', value: nrt(sum(paid, x => x.amount_nrt)), note: count(paid.length, 'payment'), pick: () => setPicked({ status: 'completed' }) },
        { label: 'Paid out of all started', value: closed.length ? `${Math.round((paid.length / closed.length) * 100)}%` : 'None yet', note: 'Without those still open' },
        { label: 'Reported by the payer', value: String(rows.filter(x => x.is_reported).length), warn: rows.some(x => x.is_reported), pick: () => setPicked({ reported: 'yes' }) },
      ]} />
      <List data={data} name="Checkouts" id={x => x.id} hint="Seller, payer, text or number" picked={picked} setPicked={setPicked} date={x => x.created_at}
        find={x => [seller(x), x.seller?.email, payer(x), x.payer?.email, readableText(x.description)]} ids={x => [x.id, x.transaction_id]}
        filters={[
          { key: 'status', label: 'Status', of: state, names: k => STATUS[k]?.[0] ?? words(k) }, { key: 'kind', label: 'Kind', of: x => (x.is_subscription ? 'sub' : 'once'), names: { sub: 'Subscription', once: 'One payment' } },
          { key: 'country', label: 'Country of the seller', flag: true, of: country }, { key: 'reported', label: 'Reported', of: x => (x.is_reported ? 'yes' : 'no'), names: { yes: 'Reported', no: 'Not reported' } },
        ]}
        total={x => { const p = x.filter(y => y.status === 'completed'), n = sum(p, y => y.amount_nrt); return `${count(x.length, 'checkout')}, ${p.length.toLocaleString('en-US')} paid with ${nrt(n)}, about ${dollars(n * price)} at today's price`; }}
        columns={[
          { head: 'Seller', sort: x => seller(x).toLowerCase(), cell: x => <Two top={seller(x)} under={readableText(x.description) || readableId('PAY', x.id)} /> },
          { head: 'Status', phone: 'side', sort: state, cell: x => <Status s={x} /> },
          { head: 'Payer', sort: x => payer(x).toLowerCase(), cell: x => <span className="[overflow-wrap:anywhere]">{payer(x)}</span> },
          { head: 'Kind', cell: x => <span className="inline-flex items-center gap-2"><Kind>{x.is_subscription ? 'Subscription' : 'One payment'}</Kind>{x.is_reported && <Flag size={15} className="text-red-700 dark:text-red-400" aria-label="Reported" />}</span> },
          { head: 'Amount', right: true, sort: x => Number(x.amount_nrt), cell: x => <Two top={nrt(x.amount_nrt)} under={dollars(Number(x.amount_nrt) * price)} /> },
          { head: 'Started', sort: x => x.created_at, cell: x => <span className="whitespace-nowrap">{when(x.created_at)}</span> },
        ]}
        open={setS}
        file={{ name: 'netreward-checkouts', head: ['Checkout', 'Seller', 'Seller email', 'Payer', 'Payer email', 'Country', 'Text', 'Kind', 'NRT', 'Status', 'Reported', 'Started', 'Paid'], row: x => [readableId('PAY', x.id), seller(x), x.seller?.email ?? x.merchant_email, payer(x), x.payer?.email ?? x.payer_email, country(x), readableText(x.description), x.is_subscription ? 'subscription' : 'once', Number(x.amount_nrt), state(x), x.is_reported ? 'yes' : '', x.created_at, x.paid_at] }}
        empty="Nobody has started a checkout yet." />
      <Window open={!!s} close={() => setS(null)} title="Checkout">
        {s && <>
          <div className="flex items-center justify-between gap-3"><div><p className="text-2xl font-black">{nrt(s.amount_nrt)}</p><p className="text-sm text-text-secondary">About {dollars(Number(s.amount_nrt) * price)} at today's price</p></div><Status s={s} /></div>
          {s.is_reported && <Note tone="bad">The payer reported this payment. Look for a ticket from them under Support Tickets.</Note>}
          <Facts rows={[
            ['Checkout', readableId('PAY', s.id), s.id], ['For', readableText(s.description)], ['Seller', seller(s)], ['Seller email', s.seller?.email ?? s.merchant_email], ['Payer', payer(s)], ['Payer email', s.payer?.email ?? s.payer_email],
            ['Kind', s.is_subscription ? `Subscription${s.billing_interval ? `, every ${s.billing_interval}` : ''}` : 'One payment'], ['Started', when(s.created_at)], ['Paid', s.paid_at && when(s.paid_at)], ['Can be paid until', state(s) === 'pending' && s.expires_at && when(s.expires_at)],
            ['Transaction', s.transaction_id && readableId('TXN', s.transaction_id), s.transaction_id ?? undefined],
          ]} />
        </>}
      </Window>
    </div>
  );
}
