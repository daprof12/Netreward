import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { useToastStore } from '@/stores/useToastStore';
import { SOURCES, amount, cash, message, nrt, saveTable, treasuryApi, ui, when, type CashAccount, type Movement } from '@/lib/treasury';
import { ListState, More, useList } from './ListParts';

const left = (m: Movement) => (m.balance == null ? 'Not known' : m.currency === 'NRT' ? nrt(m.balance) : cash(m.balance, m.currency));

/** Every change of the reserve and the cash accounts. */
export default function Movements({ accounts, account, setAccount, version }: { accounts: CashAccount[]; account: string; setAccount: (v: string) => void; version: number }) {
  const [source, setSource] = useState('');
  const [saving, setSaving] = useState(false);
  const { showToast } = useToastStore();
  const { state, error, more, next, again } = useList<Movement>((l, o) => treasuryApi.movements(account, source, l, o), `${account}|${source}`);
  useEffect(() => { if (version) void again(); }, [version]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async () => {
    setSaving(true);
    try {
      const all: Movement[] = [];
      for (let i = 0; i < 20; i++) { const r = await treasuryApi.movements(account, source, 1000, i * 1000); all.push(...r.rows); if (r.rows.length < 1000) break; }
      saveTable('treasury-movements.csv', ['When', 'Account', 'Currency', 'Change', 'Left', 'Why', 'Reason', 'By'], all.map(m => [new Date(m.at).toISOString(), m.account_name, m.currency, Number(m.change), m.balance == null ? '' : Number(m.balance), SOURCES[m.source] ?? m.source, m.reason, m.by_name]));
    } catch (e) { showToast(message(e), 'danger'); } finally { setSaving(false); }
  };

  return (
    <section className={ui.card} aria-label="Movements">
      <div className="flex flex-wrap items-end gap-3 p-4 border-b border-glass-border">
        <div className="flex-1 min-w-40"><label className={ui.label} htmlFor="m-acc">Account</label><select id="m-acc" className={ui.input} value={account} onChange={e => setAccount(e.target.value)}><option value="">All accounts</option><option value="nrt">NRT reserve</option>{accounts.map(a => <option key={a.id} value={a.id}>{a.name}, {a.currency}</option>)}</select></div>
        <div className="flex-1 min-w-40"><label className={ui.label} htmlFor="m-why">Why</label><select id="m-why" className={ui.input} value={source} onChange={e => setSource(e.target.value)}><option value="">Every kind</option>{Object.entries(SOURCES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
        <button className={ui.soft} disabled={saving || !state?.total} onClick={() => void save()}><Download size={16} />Save as a file</button>
      </div>
      {!state?.rows.length || error ? <ListState error={error} loading={!state} retry={again} empty={account || source ? 'Nothing fits this choice.' : 'Nothing has moved yet. Purchases, payouts and corrections show up here by themselves.'} /> : <>
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-text-secondary bg-bg-secondary">{['When', 'Account', 'Why', 'Change', 'Left after it'].map((h, i) => <th key={h} className={`px-4 py-3 font-bold whitespace-nowrap ${i > 2 ? 'text-right' : ''}`}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-glass-border">{state.rows.map(m => (
              <tr key={m.id} className="align-top">
                <td className="px-4 py-3 whitespace-nowrap text-text-secondary">{when(m.at)}</td>
                <td className="px-4 py-3">{m.account_name}</td>
                <td className="px-4 py-3">{SOURCES[m.source] ?? m.source}{(m.reason || m.by_name) && <span className="block text-xs text-text-secondary break-words max-w-md">{[m.reason, m.by_name && `by ${m.by_name}`].filter(Boolean).join(', ')}</span>}</td>
                <td className={`px-4 py-3 text-right font-bold tabular-nums whitespace-nowrap ${m.change > 0 ? ui.good : ''}`}>{amount(m)}</td>
                <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap text-text-secondary">{left(m)}</td>
              </tr>))}</tbody>
          </table>
        </div>
        <ul className="md:hidden divide-y divide-glass-border">{state.rows.map(m => (
          <li key={m.id} className="p-4 text-sm">
            <div className="flex justify-between gap-3"><b className="min-w-0">{SOURCES[m.source] ?? m.source}</b><b className={`tabular-nums text-right ${m.change > 0 ? ui.good : ''}`}>{amount(m)}</b></div>
            <p className="text-xs text-text-secondary mt-1">{m.account_name}, {when(m.at)}{m.by_name && `, by ${m.by_name}`}</p>
            {m.reason && <p className="text-xs mt-1 break-words">{m.reason}</p>}
            {m.balance != null && <p className="text-xs text-text-secondary mt-1">Left after it: {left(m)}</p>}
          </li>))}</ul>
        <More shown={state.rows.length} total={state.total} busy={more} next={next} />
      </>}
    </section>
  );
}
