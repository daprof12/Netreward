import { useEffect, useState } from 'react';
import { confirmAction } from '@/lib/confirm';
import { supabase } from '@/lib/supabase';
import { message, ui } from '@/lib/treasury';
import { useToastStore } from '@/stores/useToastStore';

interface Rules { bank_identity: boolean; crypto_identity: boolean }
const ROWS: [keyof Rules, string, string][] = [
  ['bank_identity', 'Bank: only to the verified person', 'The person passed the identity check and the bank account is in the same name.'],
  ['crypto_identity', 'Solana: only for verified people', 'A wallet address has no name, so only the identity check counts.'],
];

/** Who may withdraw. The database applies it, so it also holds for older apps. */
export default function WithdrawalRules() {
  const { showToast } = useToastStore(), [r, setR] = useState<Rules | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { void supabase.rpc('withdrawal_rules').then(({ data, error: e }) => (e ? setError(message(e)) : setR(data))); }, []);
  const set = async (k: keyof Rules, on: boolean) => {
    if (!r || (!on && !(await confirmAction({ title: 'Allow withdrawals without this check?', message: 'People who are not verified can then withdraw. You have to check who they are yourself.', confirmLabel: 'Allow', danger: true })))) return;
    setBusy(true); setError('');
    const { data, error: e } = await supabase.rpc('set_withdrawal_rules', { p_rules: { ...r, [k]: on } });
    setBusy(false);
    if (e) setError(message(e)); else { setR(data); showToast('Saved.', 'success'); }
  };
  return (
    <section className={`${ui.card} p-4`} aria-label="Who may withdraw"><h2 className="font-bold">Who may withdraw</h2>
      {r && <div className="grid sm:grid-cols-2 gap-x-6">{ROWS.map(([k, title, text]) => (
        <label key={k} className="flex items-start gap-3 pt-3 cursor-pointer"><input type="checkbox" className="mt-0.5 w-5 h-5 shrink-0 accent-[var(--accent-primary)]" checked={r[k]} disabled={busy} onChange={e => set(k, e.target.checked)} /><span><b className="block text-sm">{title}</b><span className="block text-xs text-text-secondary mt-0.5">{text}</span></span></label>))}</div>}
      {error && <p role="alert" className={`text-sm mt-2 ${ui.bad}`}>{error}</p>}
    </section>
  );
}
