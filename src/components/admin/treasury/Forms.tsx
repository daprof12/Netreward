import { useState, type FormEvent, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import Modal from '@/components/ui/Modal';
import { useToastStore } from '@/stores/useToastStore';
import { cash, message, nrt, readNumber, treasuryApi, ui, type CashAccount } from '@/lib/treasury';

export type Dialog = { kind: 'reserve' } | { kind: 'limit'; account: CashAccount | null } | { kind: 'change'; account: CashAccount } | { kind: 'add' };
interface Props { dialog: Dialog | null; reserve: { nrt: number; lowAt: number | null } | null; close: () => void; saved: () => void }

const Number_ = ({ id, label, unit, value, set, note, focus }: { id: string; label: string; unit: string; value: string; set: (v: string) => void; note?: ReactNode; focus?: boolean }) => (
  <div><label className={ui.label} htmlFor={id}>{label}</label><div className="relative"><input id={id} inputMode="decimal" autoComplete="off" data-autofocus={focus || undefined} className={`${ui.input} !pr-16`} value={value} onChange={e => set(e.target.value)} /><span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-text-secondary">{unit}</span></div>{note && <p className="text-xs text-text-secondary mt-1.5">{note}</p>}</div>
);
const Reason = ({ value, set, hint }: { value: string; set: (v: string) => void; hint: string }) => (
  <div><label className={ui.label} htmlFor="t-why">Reason</label><input id="t-why" maxLength={300} className={ui.input} placeholder={hint} value={value} onChange={e => set(e.target.value)} /><p className="text-xs text-text-secondary mt-1.5">It is kept with your name and cannot be changed later.</p></div>
);

/** The windows that change something in the treasury. */
export default function Forms(p: Props) {
  const title = !p.dialog ? '' : p.dialog.kind === 'reserve' ? 'Correct the NRT reserve' : p.dialog.kind === 'add' ? 'Add a cash account' : p.dialog.kind === 'change' ? `${p.dialog.account.name}, ${p.dialog.account.currency}` : p.dialog.account ? `Settings for ${p.dialog.account.name}, ${p.dialog.account.currency}` : 'Warn me about the reserve';
  const [busy, setBusy] = useState(false);
  return <Modal isOpen={!!p.dialog} onClose={p.close} title={title} busy={busy} className="sm:max-w-md">{p.dialog && <Body {...p} dialog={p.dialog} busy={busy} setBusy={setBusy} />}</Modal>;
}

function Body({ dialog: d, reserve, close, saved, busy, setBusy }: Props & { dialog: Dialog; busy: boolean; setBusy: (b: boolean) => void }) {
  const { showToast } = useToastStore();
  const acc = 'account' in d ? d.account : null, unit = acc?.currency ?? 'NRT';
  const [kind, setKind] = useState<'in' | 'out' | 'set'>('out');
  const [value, setValue] = useState(''), [why, setWhy] = useState(''), [name, setName] = useState(''), [currency, setCurrency] = useState('NGN');
  const [limit, setLimit] = useState(() => String((acc ? acc.lowAt : reserve?.lowAt) ?? '')), [counted, setCounted] = useState(acc?.counted ?? true);
  const [error, setError] = useState('');
  const v = readNumber(value), was = Number(acc ? acc.balance : reserve?.nrt ?? 0);
  const after = v == null ? null : d.kind === 'reserve' || kind === 'set' ? v : kind === 'in' ? was + v : was - v;
  const show = (x: number) => (acc ? cash(x, unit) : nrt(x));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const low = limit.trim() ? readNumber(limit) : null;
    if (d.kind === 'limit' ? !!limit.trim() && low == null : v == null) return setError('Write the amount in digits, for example 5000.');
    if (d.kind !== 'limit' && why.trim().length < 5) return setError('Write a reason of at least 5 letters.');
    if (d.kind === 'change' && after! < 0) return setError(`The account only holds ${show(was)}.`);
    setBusy(true); setError('');
    try {
      if (d.kind === 'reserve') await treasuryApi.changeReserve(reserve!.nrt, v!, why);
      else if (d.kind === 'change') await treasuryApi.changeCash(acc!.id, acc!.balance, kind, v!, why);
      else if (d.kind === 'add') await treasuryApi.addCash(name, currency, v!, why);
      else await treasuryApi.settings(acc?.id ?? null, low, counted);
      showToast('Saved.', 'success'); close();
    } catch (x) { setError(message(x)); } finally { setBusy(false); saved(); }
  };

  return (
    <form className="space-y-4 mt-3" onSubmit={submit}>
      {d.kind === 'reserve' && <>
        <p className="text-sm text-text-secondary">The app counts <b className="text-text-primary">{nrt(was)}</b> now. Correct it only when it differs from what you really hold, or when you put more NRT aside. No tokens are sent.</p>
        <Number_ id="t-v" label="The right balance" unit="NRT" value={value} set={setValue} focus />
        <Reason value={why} set={setWhy} hint="Counted the treasury wallet" />
      </>}
      {d.kind === 'change' && <>
        <p className="text-sm text-text-secondary">This account holds <b className="text-text-primary">{show(was)}</b>. No money is sent from here: you write down what already happened.</p>
        <div role="radiogroup" aria-label="What happened" className="grid grid-cols-3 gap-2">{([['out', 'Went out'], ['in', 'Came in'], ['set', 'Set balance']] as const).map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)} className={`min-h-11 px-2 rounded-xl text-sm font-bold border ${kind === k ? 'bg-accent-primary text-white border-accent-primary' : 'border-glass-border bg-bg-secondary'}`}>{l}</button>)}</div>
        <Number_ id="t-v" label={kind === 'set' ? 'The right balance' : 'Amount'} unit={unit} value={value} set={setValue} focus />
        <Reason value={why} set={setWhy} hint={kind === 'out' ? 'Paid withdrawal WDR-1F0CA2B3' : kind === 'in' ? 'Topped up from the bank' : 'Same as in the Paystack dashboard'} />
      </>}
      {d.kind === 'add' && <>
        <p className="text-sm text-text-secondary">For a bank or payment account that you pay people from. The app makes one by itself for a payment provider that takes a payment.</p>
        <div className="grid grid-cols-[1fr_7rem] gap-3"><div><label className={ui.label} htmlFor="t-n">Name</label><input id="t-n" data-autofocus required maxLength={60} className={ui.input} placeholder="Company bank account" value={name} onChange={e => setName(e.target.value)} /></div><div><label className={ui.label} htmlFor="t-c">Currency</label><input id="t-c" required maxLength={3} className={`${ui.input} uppercase`} value={currency} onChange={e => setCurrency(e.target.value.toUpperCase())} /></div></div>
        <Number_ id="t-v" label="Money in it now" unit={currency} value={value} set={setValue} />
        <Reason value={why} set={setWhy} hint="Balance on the bank statement" />
      </>}
      {d.kind === 'limit' && <>
        <Number_ id="t-l" label="Warn when it falls below" unit={unit} value={limit} set={setLimit} focus note="You then see it on this page and in the bell. Leave it empty for no warning." />
        {acc && <label className="flex items-start gap-3 text-sm cursor-pointer"><input type="checkbox" className="mt-0.5 w-5 h-5 accent-emerald-700" checked={counted} onChange={e => setCounted(e.target.checked)} /><span><b>Count it in the totals</b><span className="block text-xs text-text-secondary">Switch this off for an account that you no longer pay from. Purchases are still added to it.</span></span></label>}
      </>}
      {after != null && after !== was && d.kind !== 'add' && d.kind !== 'limit' && after >= 0 && <p className="p-3 rounded-xl bg-bg-secondary text-sm">From {show(was)} to <b>{show(after)}</b></p>}
      {error && <p role="alert" className={`text-sm ${ui.bad}`}>{error}</p>}
      <div className="flex gap-3 pt-1"><button type="button" className={`${ui.soft} flex-1`} disabled={busy} onClick={close}>Cancel</button><button className={`${ui.strong} flex-1`} disabled={busy}>{busy && <Loader2 size={16} className="animate-spin" />}Save</button></div>
    </form>
  );
}
