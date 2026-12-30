import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { btn, Facts, Kind, List, Note, PageHead, Stats, Tabs, Tag, Two, Window, type Tone } from '@/components/admin/list';
import { count, countryOf, loadAll, sum, useRows, words } from '@/lib/adminList';
import { confirmAction } from '@/lib/confirm';
import { readableId, readableText } from '@/lib/readableId';
import { supabase } from '@/lib/supabase';
import { cash, daysAgo, message, nrt, ui, when } from '@/lib/treasury';
import WithdrawalRules from '@/components/admin/WithdrawalRules';
import { useToastStore } from '@/stores/useToastStore';
import { usePageTitle } from '@/hooks/usePageTitle';

interface Withdrawal {
  id: string; user_id: string; user_email: string | null; user_country: string | null; amount_nrt: number; amount_fiat: number | null; fee_fiat: number | null; currency: string | null; status: string; withdrawal_type: string | null; crypto_address: string | null;
  bank_name: string | null; account_name_cached: string | null; account_number_cached: string | null; account_name_checked?: boolean | null; identity_check?: string | null; created_at: string; processed_at: string | null; payout_signature: string | null; transaction_id: string | null; paidFrom?: string; tax?: { tax_amount: number; tax_rate_applied: number; tax_label: string | null };
}
interface Purchase { id: string; amount: number; description: string | null; status: string; created_at: string; user_email: string | null; user_display_name: string | null; user_country: string | null }
interface Account { id: string; provider_name: string; currency: string; fiat_balance: number; status: string }

const STATUS: Record<string, [string, Tone]> = { pending: ['Waiting for you', 'warn'], processing: ['Being sent', 'info'], liquidity_failed: ['Not enough money', 'bad'], completed: ['Paid', 'good'], processed: ['Paid', 'good'], failed: ['Failed, given back', 'bad'], rejected: ['Refused, given back', 'plain'], cancelled: ['Cancelled', 'plain'] };
const WAITING = ['pending', 'processing', 'liquidity_failed'], PAID = ['completed', 'processed'];
const REASONS = ['The name on the bank account does not match your account.', 'The account number is not valid.', 'The wallet address is not valid.', 'Please finish your identity check first.'];
const crypto = (w: Withdrawal) => w.withdrawal_type === 'crypto';
const pays = (w: Withdrawal) => (crypto(w) ? nrt(w.amount_nrt) : cash(Number(w.amount_fiat ?? 0), w.currency || 'USD'));
const via = (p: Purchase) => p.description?.match(/via\s+(.+)$/i)?.[1] ?? 'Unknown';
/** The bank did not confirm the account name (script 42). */
const unchecked = (w: Withdrawal) => !crypto(w) && w.account_name_checked !== true;
const Status = ({ s }: { s: string }) => { const [l, t] = STATUS[s] ?? [words(s), 'plain' as Tone]; return <Tag tone={t}>{l}</Tag>; };

async function loadWithdrawals(): Promise<Withdrawal[]> {
  const [rows, audits, taxes] = await Promise.all([
    loadAll<Withdrawal>((a, b) => supabase.from('withdrawal_requests').select('*').order('created_at', { ascending: false }).order('id').range(a, b)),
    // Extra details. The requests are still shown when one of these cannot be read.
    loadAll<any>((a, b) => supabase.from('payout_audits').select('withdrawal_id, gateway_liquidity(provider_name)').range(a, b)).catch(() => []),
    loadAll<any>((a, b) => supabase.from('tax_deductions').select('transaction_id, tax_amount, tax_rate_applied, tax_label').range(a, b)).catch(() => []),
  ]);
  const from = new Map(audits.map(a => [a.withdrawal_id, a.gateway_liquidity?.provider_name])), tax = new Map(taxes.map(t => [t.transaction_id, t]));
  return rows.map(w => ({ ...w, paidFrom: from.get(w.id), tax: w.transaction_id ? tax.get(w.transaction_id) : undefined }));
}
const loadPurchases = () => loadAll<Purchase>((a, b) => supabase.from('transactions').select('id, amount, description, status, created_at, user_email, user_display_name, user_country').ilike('description', 'Instant Purchase%').order('created_at', { ascending: false }).order('id').range(a, b));
const loadAccounts = () => loadAll<Account>((a, b) => supabase.from('gateway_liquidity').select('id, provider_name, currency, fiat_balance, status').order('provider_name').range(a, b));

export default function AdminWithdrawals() {
  usePageTitle('Admin — Withdrawals');
  const { showToast } = useToastStore();
  const [params, setParams] = useSearchParams(), tab = params.get('tab') === 'purchases' ? 'purchases' : 'withdrawals';
  const data = useRows(loadWithdrawals, ['withdrawal_requests']), bought = useRows(loadPurchases, ['transactions']), accounts = useRows(loadAccounts, ['treasury_low']);
  const rows = data.rows ?? [], waiting = rows.filter(w => WAITING.includes(w.status)), paid = rows.filter(w => PAID.includes(w.status) && Date.now() - +new Date(w.processed_at ?? w.created_at) < 30 * 864e5);
  const purchases = (bought.rows ?? []).filter(p => p.status === 'completed' && Date.now() - +new Date(p.created_at) < 30 * 864e5);
  const [picked, setPicked] = useState<Record<string, string>>({ group: 'waiting' });
  const [openId, setOpenId] = useState<string | null>(null), [why, setWhy] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false), [p, setP] = useState<Purchase | null>(null);
  const w = rows.find(x => x.id === openId) ?? null;
  const reload = () => { void data.reload(); void bought.reload(); void accounts.reload(); };
  /** Money that waits in one currency, next to what the accounts hold. */
  const need = (currency: string) => sum(waiting.filter(x => !crypto(x) && x.currency === currency), x => x.amount_fiat);

  const decide = async (to: 'completed' | 'failed' | 'rejected') => {
    if (!w) return;
    if (to !== 'completed' && why.trim().length < 5) return setError('Write a reason. The person reads it next to the refund.');
    setError('');
    const again = w.status === 'processing', onChain = crypto(w) && to === 'completed';
    if (!again && !(await confirmAction({
      title: to !== 'completed' ? 'Give the NRT back?' : onChain ? 'Send this NRT now?' : 'Did you send this money?',
      message: to !== 'completed' ? 'The person gets the NRT back with your reason. This is final.' : onChain ? 'The tokens leave the company wallet on Solana. This cannot be undone.' : 'Say yes only after the bank transfer is made. The app does not send the money itself. This is final.',
      details: to !== 'completed' ? [['Goes back', nrt(w.amount_nrt)], ['To', w.user_email ?? 'Unknown']] : onChain ? [['Amount', nrt(w.amount_nrt)], ['Address', w.crypto_address ?? '']] : [['Amount', pays(w)], ['Bank', w.bank_name ?? '–'], ['Name', `${w.account_name_cached ?? '–'}${unchecked(w) ? ' (not checked)' : ''}`], ['Number', w.account_number_cached ?? '–']],
      confirmLabel: to !== 'completed' ? 'Give back' : onChain ? 'Send' : 'Yes, it is sent', danger: to !== 'completed' || onChain,
    }))) return;
    setBusy(true);
    try {
      if (onChain) {
        // The server reads the amount and address itself, and can never pay the same request twice.
        const { data: r, error: e } = await supabase.functions.invoke('dispense-nrt', { body: { withdrawal_id: w.id } });
        if (e || !r?.success) { const reply = await (e as any)?.context?.json?.().catch(() => null); throw new Error(r?.error || reply?.error || e?.message || 'The tokens could not be sent.'); }
        showToast('NRT sent. The person was told.', 'success');
      } else {
        const { data: r, error: e } = await supabase.rpc('admin_process_withdrawal', { p_withdrawal_id: w.id, p_status: to, p_reason: to === 'completed' ? null : `Refund of your withdrawal: ${why.trim()}` });
        if (e) throw e;
        if (!r?.success) throw new Error('Nothing was changed. Refresh the page and try again.');
        showToast(r.refunded ? 'The NRT is back with the person.' : 'Marked as paid. The person was told.', 'success');
      }
      setOpenId(null);
    } catch (e) { setError(message(e)); }
    finally { setBusy(false); reload(); }
  };

  return (
    <div className="space-y-5">
      <PageHead title="Fiat Management" sub="Withdrawals you pay out, and NRT that people bought." busy={data.busy || bought.busy} reload={reload}><Link to="/admin/config/treasury" className={btn.soft}>Treasury</Link></PageHead>
      <Stats ready={!!data.rows && !!bought.rows} items={[
        { label: 'Waiting to be paid', value: String(waiting.length), warn: waiting.length > 0, note: waiting.length ? `Oldest: ${daysAgo(waiting.at(-1)!.created_at)}` : 'Nothing to do', pick: () => { setParams({}, { replace: true }); setPicked({ group: 'waiting' }); } },
        { label: 'NRT in those requests', value: nrt(sum(waiting, x => x.amount_nrt)), note: 'Already taken from the wallets' },
        { label: 'Paid out in 30 days', value: nrt(sum(paid, x => x.amount_nrt)), note: count(paid.length, 'withdrawal'), pick: () => { setParams({}, { replace: true }); setPicked({ group: 'paid' }); } },
        { label: 'Bought in 30 days', value: nrt(sum(purchases, x => x.amount)), note: count(purchases.length, 'purchase'), pick: () => setParams({ tab: 'purchases' }, { replace: true }) },
      ]} />
      {accounts.error ? <Note tone="bad">The cash accounts could not be loaded: {accounts.error}</Note> : !!accounts.rows?.length && <section className={`${ui.card} p-4`} aria-label="Cash accounts"><h2 className="font-bold">Money to pay from</h2>
        <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-6 mt-2">{accounts.rows.map(a => { const n = need(a.currency), have = sum(accounts.rows!.filter(x => x.currency === a.currency && x.status === 'active'), x => x.fiat_balance); return <li key={a.id} className="flex justify-between items-center gap-3 py-2 text-sm border-b border-glass-border"><Two top={a.provider_name} under={a.status === 'active' ? (n > have ? `Too little: ${cash(n, a.currency)} waits` : undefined) : 'Switched off'} /><b className={`text-right tabular-nums ${n > have ? ui.bad : ''}`}>{cash(Number(a.fiat_balance), a.currency)}</b></li>; })}</ul></section>}
      <WithdrawalRules />
      <Tabs label="Fiat" on={tab} pick={k => setParams(k === 'purchases' ? { tab: k } : {}, { replace: true })} items={[['withdrawals', 'Withdrawals', waiting.length], ['purchases', 'Purchases']]} />

      {tab === 'withdrawals' ? <List key="w" data={data} name="Withdrawals" id={x => x.id} hint="Email, bank name, account or number" picked={picked} setPicked={setPicked} date={x => x.created_at} start={params.get('q') ?? ''}
        find={x => [x.user_email, x.bank_name, x.account_name_cached, x.account_number_cached, x.crypto_address]} ids={x => [x.id]}
        filters={[
          { key: 'group', label: 'State', of: x => (WAITING.includes(x.status) ? 'waiting' : PAID.includes(x.status) ? 'paid' : 'back'), names: { waiting: 'Waiting', paid: 'Paid', back: 'Not paid, given back' }, order: ['waiting', 'paid', 'back'] },
          { key: 'way', label: 'Sent by', of: x => (crypto(x) ? 'crypto' : 'bank'), names: { crypto: 'Solana', bank: 'Bank' } }, { key: 'cur', label: 'Currency', of: x => (crypto(x) ? 'NRT' : x.currency || 'USD') }, { key: 'country', label: 'Country', of: x => countryOf(x.user_country) },
        ]}
        total={x => `${count(x.length, 'withdrawal')}, ${nrt(sum(x, y => y.amount_nrt))}`}
        columns={[
          { head: 'Person', sort: x => x.user_email ?? '', cell: x => <Two top={x.user_email || 'Deleted account'} under={`${readableId('WDR', x.id)}, ${countryOf(x.user_country)}`} /> },
          { head: 'Status', phone: 'side', sort: x => x.status, cell: x => <Status s={x.status} /> },
          { head: 'Sent by', cell: x => <><Kind>{crypto(x) ? 'Solana' : x.bank_name || 'Bank'}</Kind>{unchecked(x) && WAITING.includes(x.status) && <p className="text-xs text-text-secondary mt-1">Name not checked</p>}</> },
          { head: 'Person gets', right: true, sort: x => Number(x.amount_nrt), cell: x => <Two top={pays(x)} under={crypto(x) ? undefined : `for ${nrt(x.amount_nrt)}`} /> },
          { head: 'Asked', sort: x => x.created_at, cell: x => <span className="whitespace-nowrap">{when(x.created_at)}</span> },
        ]}
        open={x => { setOpenId(x.id); setWhy(''); setError(''); }} openLabel={x => (x.status === 'pending' ? 'Decide' : 'Open')}
        file={{ name: 'netreward-withdrawals', head: ['Withdrawal', 'Email', 'Country', 'NRT', 'Amount', 'Fee', 'Currency', 'Sent by', 'Bank', 'Name', 'Name checked', 'Number or address', 'Status', 'Asked', 'Decided', 'Solana signature'], row: x => [readableId('WDR', x.id), x.user_email, countryOf(x.user_country), Number(x.amount_nrt), x.amount_fiat, x.fee_fiat, crypto(x) ? 'NRT' : x.currency, crypto(x) ? 'Solana' : 'Bank', x.bank_name, x.account_name_cached, crypto(x) ? '' : unchecked(x) ? 'No' : 'Yes', crypto(x) ? x.crypto_address : x.account_number_cached, x.status, x.created_at, x.processed_at, x.payout_signature] }}
        empty="Nobody has asked for a withdrawal yet." />
      : <List key="p" data={bought} name="Purchases" id={x => x.id} hint="Person or number" date={x => x.created_at} find={x => [x.user_email, x.user_display_name, readableText(x.description)]} ids={x => [x.id]}
        filters={[{ key: 'status', label: 'Status', of: x => x.status, names: words }, { key: 'via', label: 'Paid with', of: via }, { key: 'country', label: 'Country', of: x => countryOf(x.user_country) }]}
        total={x => `${count(x.length, 'purchase')}, ${nrt(sum(x.filter(y => y.status === 'completed'), y => y.amount))} paid`}
        columns={[
          { head: 'Person', cell: x => <Two top={x.user_display_name || x.user_email || 'Deleted account'} under={x.user_display_name ? x.user_email : undefined} /> },
          { head: 'Status', phone: 'side', sort: x => x.status, cell: x => <Tag tone={x.status === 'completed' ? 'good' : x.status === 'pending' ? 'warn' : 'bad'}>{x.status === 'completed' ? 'Paid' : words(x.status)}</Tag> },
          { head: 'Paid with', cell: x => <Kind>{via(x)}</Kind> }, { head: 'Amount', right: true, sort: x => Number(x.amount), cell: x => <b>{nrt(x.amount)}</b> },
          { head: 'Country', phone: 'hide', cell: x => countryOf(x.user_country) }, { head: 'Date', sort: x => x.created_at, cell: x => <span className="whitespace-nowrap">{when(x.created_at)}</span> },
        ]}
        open={setP}
        file={{ name: 'netreward-purchases', head: ['Purchase', 'Person', 'Email', 'Country', 'NRT', 'Paid with', 'Status', 'Date'], row: x => [readableId('DEP', x.id), x.user_display_name, x.user_email, countryOf(x.user_country), Number(x.amount), via(x), x.status, x.created_at] }}
        empty="Nobody has bought NRT in the app yet." />}

      <Window open={!!w} close={() => setOpenId(null)} title={`Withdrawal ${readableId('WDR', w?.id)}`} busy={busy}>
        {w && <>
          <div className="flex items-center justify-between gap-3"><div className="min-w-0"><p className="text-xs font-bold text-text-secondary">The person gets</p><p className="text-2xl font-black [overflow-wrap:anywhere]">{pays(w)}</p></div><Status s={w.status} /></div>
          <Facts rows={[
            ['Email', w.user_email], ['Country', countryOf(w.user_country)], ['Taken from the wallet', nrt(w.amount_nrt)], ['Fee kept', !crypto(w) && Number(w.fee_fiat) > 0 && cash(Number(w.fee_fiat), w.currency || 'USD')], ['Tax', w.tax && `${nrt(w.tax.tax_amount)}, ${w.tax.tax_rate_applied}% ${w.tax.tax_label ?? ''}`],
            ...(crypto(w) ? [['Solana address', w.crypto_address, w.crypto_address ?? undefined]] : [['Bank', w.bank_name || 'Not given'], ['Name on the account', w.account_name_cached || 'Not given'], ['Name checked', unchecked(w) ? 'No, the person typed it' : 'Yes, by the bank'], ['Verified person', w.identity_check === 'match' ? 'Same name as on the ID' : w.identity_check === 'no_name' ? 'Verified, but the name on the ID was not kept' : 'Not compared'], ['Account number', w.account_number_cached || 'Not given', w.account_number_cached ?? undefined]]) as [string, string | null, string?][],
            ['Asked', when(w.created_at)], ['Decided', w.processed_at && when(w.processed_at)], ['Paid from', w.paidFrom], ['Solana signature', w.payout_signature && `${w.payout_signature.slice(0, 10)}…`, w.payout_signature ?? undefined],
          ]} />
          {w.status === 'pending' && <>
            {!crypto(w) && w.identity_check !== 'match' && <Note tone="warn">Nobody compared this account with the person's ID. Look at their identity check before you pay.</Note>}
            {unchecked(w) && <Note tone="warn">The bank did not confirm this name. Compare it with the person's identity check before you pay.</Note>}
            <button className={`${btn.good} w-full`} disabled={busy} onClick={() => decide('completed')}>{busy ? 'Working' : crypto(w) ? 'Approve and send the NRT' : 'I sent the money'}</button>
            <section className="border-t border-glass-border pt-4 space-y-3"><h3 className="font-bold">Or give the NRT back</h3>
              <div><label className={ui.label} htmlFor="w-why">Reason, the person reads it</label><input id="w-why" maxLength={200} className={ui.input} value={why} onChange={e => { setWhy(e.target.value); setError(''); }} /></div>
              <div className="flex flex-wrap gap-2">{REASONS.map(x => <button key={x} type="button" className="min-h-10 px-3 rounded-lg border border-glass-border text-xs text-left hover:bg-bg-secondary" onClick={() => { setWhy(x); setError(''); }}>{x}</button>)}</div>
              <div className="flex flex-wrap gap-2"><button className={`${btn.bad} flex-1`} disabled={busy} onClick={() => decide('rejected')}>Refuse</button><button className={`${btn.bad} flex-1`} disabled={busy} onClick={() => decide('failed')}>Payment failed</button></div>
            </section>
          </>}
          {w.status === 'processing' && (crypto(w) ? <><Note>The NRT may already be sent. This button only checks that payment and never sends a second one.</Note><button className={`${btn.strong} w-full`} disabled={busy} onClick={() => decide('completed')}>{busy ? 'Checking' : 'Check the payment'}</button></> : <Note>This payment is being handled by the payment provider.</Note>)}
          {error && <p role="alert" className={`text-sm ${ui.bad}`}>{error}</p>}
        </>}
      </Window>
      <Window open={!!p} close={() => setP(null)} title="Purchase">{p && <><p className="text-2xl font-black">{nrt(p.amount)}</p><Facts rows={[['Purchase', readableId('DEP', p.id), p.id], ['Person', p.user_display_name], ['Email', p.user_email], ['Country', countryOf(p.user_country)], ['Paid with', via(p)], ['Text', readableText(p.description)], ['Status', words(p.status)], ['Date', when(p.created_at)]]} /></>}</Window>
    </div>
  );
}
