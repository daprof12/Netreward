import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Flag } from 'lucide-react';
import { Facts, Kind, List, Note, PageHead, Stats, Tag, Two, Window, type Tone } from '@/components/admin/list';
import { count, countryOf, loadAll, sum, useRows, words } from '@/lib/adminList';
import { readableId, readableText } from '@/lib/readableId';
import { supabase } from '@/lib/supabase';
import { nrt, when } from '@/lib/treasury';
import { usePageTitle } from '@/hooks/usePageTitle';

interface Row { id: string; amount: number; tx_type: string; status: string; description: string | null; blockchain_signature: string | null; created_at: string; user_id: string | null; user_email: string | null; user_country: string | null; user_display_name: string | null; is_reported: boolean | null }
const TYPE: Record<string, string> = {
  deposit: 'NRT bought', withdrawal: 'Withdrawal', p2p: 'P2P trade', scan2pay: 'Checkout', reward: 'Reward', leaderboard_reward: 'Leaderboard prize', referral_bonus: 'Invite bonus', referrals: 'Invite bonus',
  campaign_earned: 'Campaign reward', escrow: 'Campaign budget', escrow_lock: 'Locked in a trade', refund: 'Refund', fee: 'Fee', nrt_spent: 'NRT spent',
};
const STATUS: Record<string, [string, Tone]> = { completed: ['Done', 'good'], pending: ['Waiting', 'warn'], failed: ['Failed', 'bad'], rejected: ['Refused', 'bad'], cancelled: ['Cancelled', 'plain'] };
const load = () => loadAll<Row>((a, b) => supabase.from('transactions').select('id, amount, tx_type, status, description, blockchain_signature, created_at, user_id, user_email, user_country, user_display_name, is_reported').order('created_at', { ascending: false }).order('id').range(a, b));
const type = (r: Row) => TYPE[r.tx_type] ?? words(r.tx_type);
const person = (r: Row) => r.user_display_name || r.user_email || 'Deleted account';
const Status = ({ s }: { s: string }) => { const [l, t] = STATUS[s] ?? [words(s), 'plain' as Tone]; return <Tag tone={t}>{l}</Tag>; };
/** A real Solana signature. Anything else in the column is not a link. */
const signature = (s: string | null) => (s && /^[1-9A-HJ-NP-Za-km-z]{80,90}$/.test(s) ? s : null);

export default function AdminTransactions() {
  usePageTitle('Admin — Transactions');
  const data = useRows(load, ['transactions', 'wallets']);
  const rows = data.rows ?? [], [params] = useSearchParams();
  const [picked, setPicked] = useState<Record<string, string>>({}), [r, setR] = useState<Row | null>(null);
  const month = rows.filter(x => x.status === 'completed' && Date.now() - +new Date(x.created_at) < 30 * 864e5), waiting = rows.filter(x => x.status === 'pending'), reported = rows.filter(x => x.is_reported);
  const sig = signature(r?.blockchain_signature ?? null);
  return (
    <div className="space-y-5">
      <PageHead title="Transactions" sub="Every change of a wallet: rewards, purchases, trades, payments and withdrawals. This page only shows them." busy={data.busy} reload={data.reload} />
      <Stats ready={!!data.rows} items={[
        { label: 'Done in 30 days', value: nrt(sum(month, x => Math.abs(x.amount))), note: count(month.length, 'transaction') },
        { label: 'Waiting', value: waiting.length.toLocaleString('en-US'), note: nrt(sum(waiting, x => Math.abs(x.amount))), pick: () => setPicked({ status: 'pending' }) },
        { label: 'Reported by a person', value: reported.length.toLocaleString('en-US'), warn: reported.length > 0, note: 'They pressed "Report"', pick: () => setPicked({ reported: 'yes' }) },
        { label: 'All transactions', value: rows.length.toLocaleString('en-US'), pick: () => setPicked({}) },
      ]} />
      <List data={data} name="Transactions" id={x => x.id} hint="Person, text or transaction number" start={params.get('q') ?? ''} picked={picked} setPicked={setPicked} date={x => x.created_at}
        find={x => [x.user_email, x.user_display_name, readableText(x.description), x.blockchain_signature]} ids={x => [x.id]}
        filters={[
          { key: 'type', label: 'Type', of: type }, { key: 'status', label: 'Status', of: x => x.status, names: s => STATUS[s]?.[0] ?? words(s) },
          { key: 'country', label: 'Country', of: x => countryOf(x.user_country) }, { key: 'reported', label: 'Reported', of: x => (x.is_reported ? 'yes' : 'no'), names: { yes: 'Reported', no: 'Not reported' }, order: ['yes', 'no'] },
        ]}
        total={x => { const done = x.filter(y => y.status === 'completed'); return `${count(x.length, 'transaction')}, of which ${done.length.toLocaleString('en-US')} done with ${nrt(sum(done, y => Math.abs(y.amount)))}`; }}
        columns={[
          { head: 'Person', sort: x => person(x).toLowerCase(), cell: x => <Two top={person(x)} under={x.user_display_name ? x.user_email : undefined} /> },
          { head: 'Status', phone: 'side', sort: x => x.status, cell: x => <Status s={x.status} /> },
          { head: 'Type', sort: type, cell: x => <span className="inline-flex items-center gap-2"><Kind>{type(x)}</Kind>{x.is_reported && <Flag size={15} className="text-red-700 dark:text-red-400" aria-label="Reported" />}</span> },
          { head: 'Amount', right: true, sort: x => Math.abs(Number(x.amount)), cell: x => <b>{nrt(x.amount)}</b> },
          { head: 'Country', phone: 'hide', sort: x => countryOf(x.user_country), cell: x => countryOf(x.user_country) },
          { head: 'Date', sort: x => x.created_at, cell: x => <span className="whitespace-nowrap">{when(x.created_at)}</span> },
        ]}
        open={setR}
        file={{ name: 'netreward-transactions', head: ['Transaction', 'Person', 'Email', 'Country', 'Type', 'NRT', 'Status', 'Text', 'Reported', 'Date', 'Solana signature'], row: x => [readableId('TXN', x.id), x.user_display_name, x.user_email, countryOf(x.user_country), type(x), Number(x.amount), x.status, readableText(x.description), x.is_reported ? 'yes' : '', x.created_at, x.blockchain_signature] }}
        empty="No transactions yet." />
      <Window open={!!r} close={() => setR(null)} title={r ? type(r) : 'Transaction'}>
        {r && <>
          <div className="flex items-center justify-between gap-3"><p className="text-2xl font-black [overflow-wrap:anywhere]">{nrt(r.amount)}</p><Status s={r.status} /></div>
          {r.is_reported && <Note tone="bad">The person reported this transaction. Look for a ticket from them under Support Tickets.</Note>}
          <Facts rows={[
            ['Transaction', readableId('TXN', r.id), r.id], ['Person', person(r)], ['Email', r.user_email], ['Country', countryOf(r.user_country)], ['Text', readableText(r.description)], ['Date', when(r.created_at)],
            ['On Solana', sig && <a className="text-accent-primary" href={`https://solscan.io/tx/${sig}`} target="_blank" rel="noopener noreferrer">{sig.slice(0, 8)}…{sig.slice(-6)}</a>, sig ?? undefined],
          ]} />
        </>}
      </Window>
    </div>
  );
}
