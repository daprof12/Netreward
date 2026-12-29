import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Clock, Download, Search, XCircle } from 'lucide-react';
import { useToastStore } from '@/stores/useToastStore';
import { readableId } from '@/lib/readableId';
import { cash, daysAgo, message, nrt, saveTable, treasuryApi, ui, when, type Payout, type PayoutFilter } from '@/lib/treasury';
import { ListState, More, useList } from './ListParts';

const LOOK: Record<string, [string, typeof Clock, string]> = {
  pending: ['Waiting', Clock, ui.warn], processing: ['Being sent', Clock, ui.warn], completed: ['Paid', CheckCircle2, ui.good], processed: ['Paid', CheckCircle2, ui.good],
  rejected: ['Refused', XCircle, ui.bad], failed: ['Failed', XCircle, ui.bad], cancelled: ['Cancelled', XCircle, 'text-text-secondary'],
};
const look = (s: string) => LOOK[s] ?? [s, Clock, 'text-text-secondary'];
const Status = ({ s }: { s: string }) => { const [l, I, c] = look(s); return <span className={`inline-flex items-center gap-1.5 font-bold whitespace-nowrap ${c}`}><I size={15} />{l}</span>; };
const gets = (p: Payout) => (p.crypto ? 'NRT to a Solana wallet' : `${cash(p.fiat ?? 0, p.currency)}${p.to ? ` to ${p.to}` : ''}`);
const decided = (p: Payout) => (p.done ? `${when(p.done)}${p.by ? ` by ${p.by}` : ''}` : `Asked ${daysAgo(p.at)}`);

/** Withdrawals, what became of them, and who decided. */
export default function Payouts({ version }: { version: number }) {
  const [filter, setFilter] = useState<PayoutFilter>(null);
  const [q, setQ] = useState('');
  const [saving, setSaving] = useState(false);
  const { showToast } = useToastStore();
  const { state, error, more, next, again } = useList<Payout>((l, o) => treasuryApi.payouts(filter, q, l, o), `${filter}|${q}`);
  useEffect(() => { if (version) void again(); }, [version]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async () => {
    setSaving(true);
    try {
      const all: Payout[] = [];
      for (let i = 0; i < 20; i++) { const r = await treasuryApi.payouts(filter, q, 1000, i * 1000); all.push(...r.rows); if (r.rows.length < 1000) break; }
      saveTable('payouts.csv', ['ID', 'Asked', 'Person', 'Email', 'NRT', 'Amount', 'Fee', 'Currency', 'Sent to', 'Status', 'Decided', 'By', 'Proof'], all.map(p => [readableId('WDR', p.id), new Date(p.at).toISOString(), p.who, p.mail, Number(p.nrt), p.crypto ? '' : Number(p.fiat ?? 0), Number(p.fee ?? 0), p.crypto ? 'NRT' : p.currency, p.crypto ? 'Solana wallet' : p.to, look(p.status)[0], p.done ? new Date(p.done).toISOString() : '', p.by, p.proof]));
      showToast('File saved. It holds personal data, so keep it safe.', 'success');
    } catch (e) { showToast(message(e), 'danger'); } finally { setSaving(false); }
  };

  return (
    <section className={ui.card} aria-label="Payouts">
      <div className="p-4 border-b border-glass-border space-y-3">
        <div className="flex flex-wrap gap-3">
          <div className="relative flex-1 min-w-52"><Search size={16} aria-hidden="true" className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-secondary" /><input type="search" aria-label="Search payouts" placeholder="Name, email, bank or ID" className={`${ui.input} !pl-10`} value={q} onChange={e => setQ(e.target.value)} /></div>
          <button className={ui.soft} disabled={saving || !state?.total} onClick={() => void save()}><Download size={16} />Save as a file</button>
          <Link to="/admin/withdrawals" className={ui.strong}>Decide withdrawals<ArrowRight size={16} /></Link>
        </div>
        <div className="flex flex-wrap gap-2">{([[null, 'All'], ['waiting', 'Waiting'], ['paid', 'Paid'], ['refused', 'Not paid']] as [PayoutFilter, string][]).map(([k, l]) => <button key={l} aria-pressed={filter === k} onClick={() => setFilter(k)} className={`min-h-10 px-4 rounded-xl text-sm font-bold border ${filter === k ? 'bg-accent-primary text-white border-accent-primary' : 'border-glass-border hover:bg-bg-secondary'}`}>{l}</button>)}</div>
      </div>
      {!state?.rows.length || error ? <ListState error={error} loading={!state} retry={again} empty={filter || q ? 'Nothing fits this choice.' : 'Nobody has withdrawn yet.'} /> : <>
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-text-secondary bg-bg-secondary">{['Person', 'NRT', 'They get', 'Status', 'Decided'].map((h, i) => <th key={h} className={`px-4 py-3 font-bold whitespace-nowrap ${i === 1 ? 'text-right' : ''}`}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-glass-border">{state.rows.map(p => (
              <tr key={p.id} className="align-top">
                <td className="px-4 py-3"><b className="break-all">{p.who || 'Unknown'}</b><span className="block text-xs text-text-secondary">{readableId('WDR', p.id)}</span></td>
                <td className="px-4 py-3 text-right font-bold tabular-nums whitespace-nowrap">{nrt(p.nrt)}</td>
                <td className="px-4 py-3">{gets(p)}{Number(p.fee) > 0 && !p.crypto && <span className="block text-xs text-text-secondary">Fee {cash(p.fee!, p.currency)}</span>}</td>
                <td className="px-4 py-3"><Status s={p.status} /></td>
                <td className="px-4 py-3 text-text-secondary">{decided(p)}{p.proof && <span className="block text-xs break-all max-w-56">{p.proof}</span>}</td>
              </tr>))}</tbody>
          </table>
        </div>
        <ul className="md:hidden divide-y divide-glass-border">{state.rows.map(p => (
          <li key={p.id} className="p-4 text-sm">
            <div className="flex justify-between gap-3"><b className="min-w-0 break-all">{p.who || 'Unknown'}</b><Status s={p.status} /></div>
            <p className="mt-1">{nrt(p.nrt)}</p><p className="text-text-secondary">{gets(p)}</p>
            <p className="text-xs text-text-secondary mt-1">{readableId('WDR', p.id)}, {decided(p)}</p>
          </li>))}</ul>
        <More shown={state.rows.length} total={state.total} busy={more} next={next} />
      </>}
    </section>
  );
}
