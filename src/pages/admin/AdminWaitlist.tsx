import { useEffect, useState } from 'react';
import { btn, Facts, List, Note, PageHead, Stats, Tabs, Tag, Two, Window, type Tone } from '@/components/admin/list';
import { useTokenPrice } from '@/hooks/useTokenPrice';
import { usePageTitle } from '@/hooks/usePageTitle';
import { count, countryOf, loadAll, sum, useRows } from '@/lib/adminList';
import { askText, confirmAction } from '@/lib/confirm';
import { supabase } from '@/lib/supabase';
import { cash, daysAgo, dollars, message, nrt, readNumber, ui, when } from '@/lib/treasury';
import { useToastStore } from '@/stores/useToastStore';

type State = 'unconfirmed' | 'no_account' | 'email_not_proven' | 'no_wallet' | 'suspended' | 'ready' | 'credited';
/** `notes`: something to check, such as amounts that did not match. */
interface Purchase { id: string; full_name: string; email: string; country: string; currency: string; amount_usd: number; amount_local: number; nrt_amount: number; gateway: string; gateway_reference: string; notes: string | null; state: State; created_at: string }
/** `app_links` is missing while database script 38 has not run. */
interface Settings { launch_date: string | null; is_active: boolean; min_purchase_usd: number; max_purchase_usd: number; app_links?: Record<string, string> }

const STATES: Record<State, [label: string, tone: Tone, help: string]> = {
  unconfirmed: ['Payment to check', 'warn', 'Find it in Paystack, then confirm it here.'],
  no_account: ['Waiting for sign-up', 'info', 'NRT is added after the buyer signs up with this email.'],
  email_not_proven: ['Email not verified', 'info', 'An account uses this email, but nobody proved it is theirs.'],
  no_wallet: ['No wallet yet', 'info', 'NRT is added when the account has a wallet.'],
  suspended: ['Account suspended', 'bad', 'NRT is added if the account is opened again.'],
  ready: ['Crediting soon', 'info', 'Added within 5 minutes, if NRT is not frozen and the treasury holds enough.'],
  credited: ['NRT credited', 'good', ''],
};
/** What the database answers after a try to credit. */
const ANSWERS: Record<string, string> = {
  credited: 'The NRT is in the buyer\'s wallet.',
  no_account: 'Confirmed. The NRT is added when the buyer signs up.',
  email_not_proven: 'Confirmed. The NRT is added when the buyer verifies their email.',
  no_wallet: 'Confirmed. The NRT is added when the account has a wallet.',
  suspended: 'Confirmed, but the account is suspended.',
  frozen: 'Confirmed. NRT is frozen, so it is added later.',
  treasury_low: 'Confirmed, but the treasury has too little NRT. Top it up.',
};
const APPS = [['android', 'Android', 'https://play.google.com/store/apps/…'], ['iphone', 'iPhone', 'https://apps.apple.com/…'], ['windows', 'Windows', 'https://…'], ['mac', 'Mac', 'https://…'], ['linux', 'Linux', 'https://…'], ['chrome', 'Chrome add-on', 'https://chromewebstore.google.com/…'], ['edge', 'Edge add-on', 'https://microsoftedge.microsoft.com/addons/…']];

/** The date field works in the admin's own time, the database in UTC. */
const localTime = (iso: string | null) => { if (!iso) return ''; const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16); };
const load = () => loadAll<Purchase>((a, b) => supabase.rpc('admin_waitlist_purchases').range(a, b));
const local = (p: Purchase) => cash(Number(p.amount_local), p.currency);

export default function AdminWaitlist() {
  usePageTitle('Admin — Waitlist & Pre-Launch');
  const { showToast } = useToastStore(), data = useRows(load, ['waitlist_pre_purchases']), rows = data.rows ?? [], [tab, setTab] = useState<'buy' | 'set'>('buy');
  const [picked, setPicked] = useState<Record<string, string>>({}), [openId, setOpenId] = useState<string | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const p = rows.find(r => r.id === openId) ?? null, todo = rows.filter(r => r.state === 'unconfirmed'), paid = rows.filter(r => r.state !== 'unconfirmed'), due = paid.filter(r => r.state !== 'credited');

  const run = async (fn: string, args: Record<string, unknown>, done?: string) => {
    setBusy(true); setError('');
    try {
      const { data, error } = await supabase.rpc(fn, args);
      if (error) throw error;
      showToast(done ?? ANSWERS[data as string] ?? 'Saved', data === 'treasury_low' || data === 'suspended' ? 'warning' : 'success');
    } catch (e) { setError(message(e)); } finally { setBusy(false); void data.reload(); }
  };
  const confirm = async (x: Purchase) => {
    const amount = await askText({
      title: 'Confirm this payment?', message: `Find this reference in your Paystack dashboard first. Go on only if the payment succeeded and the email is the same.${x.notes ? `\n\n${x.notes}` : ''}`,
      details: [['Reference', x.gateway_reference], ['Email', x.email], ['Price', local(x)], ['Buyer gets', nrt(x.nrt_amount)]], input: { label: `Amount received in Paystack (${x.currency})`, type: 'number', required: true }, confirmLabel: 'Confirm payment',
    });
    if (amount) await run('admin_confirm_waitlist_payment', { p_id: x.id, p_amount_received: Number(amount) });
  };
  const undo = async (x: Purchase) => {
    if (await confirmAction({ title: 'Undo the confirmation?', message: 'The purchase goes back to "Payment to check". No NRT was credited yet.', confirmLabel: 'Undo confirmation' })) await run('admin_undo_waitlist_confirmation', { p_id: x.id }, 'Confirmation undone');
  };
  const vouch = async (x: Purchase) => {
    if (await confirmAction({ title: 'Credit without a verified email?', danger: true, message: 'Anyone could have signed up with this email. Write to the buyer at this address first, and go on only if they answer that the account is theirs. This cannot be undone.', details: [['Email', x.email], ['NRT', nrt(x.nrt_amount)]], confirmLabel: 'Credit the NRT' })) await run('admin_credit_waitlist_purchase', { p_id: x.id });
  };

  return (
    <div className="space-y-5">
      <PageHead title="Waitlist and pre-launch" sub="NRT bought before the launch, and what the public pages show about it." busy={data.busy} reload={data.reload} />
      <Stats ready={!!data.rows} items={[
        { label: 'Payments to check', value: String(todo.length), warn: todo.length > 0, note: todo.length ? `Oldest: ${daysAgo(todo.reduce((a, b) => (a < b.created_at ? a : b.created_at), todo[0].created_at))}` : 'Nothing waits', pick: () => { setTab('buy'); setPicked({ state: 'unconfirmed' }); } },
        { label: 'NRT still to give', value: nrt(sum(due, r => r.nrt_amount)), note: `to ${count(due.length, 'buyer')}` }, { label: 'NRT credited', value: nrt(sum(paid.filter(r => r.state === 'credited'), r => r.nrt_amount)), pick: () => { setTab('buy'); setPicked({ state: 'credited' }); } },
        { label: 'Money confirmed', value: dollars(sum(paid, r => r.amount_usd)), note: `from ${count(paid.length, 'purchase')}` },
      ]} />
      <Tabs label="Waitlist" on={tab} pick={setTab} items={[['buy', 'Purchases', todo.length], ['set', 'Public pages']]} />
      {tab === 'set' ? <Pages /> : <List data={data} name="Purchases" id={r => r.id} hint="Name, email or reference" picked={picked} setPicked={setPicked} date={r => r.created_at} find={r => [r.full_name, r.email, r.gateway_reference]}
        filters={[{ key: 'state', label: 'State', of: r => r.state, names: s => STATES[s as State]?.[0] ?? s, order: Object.keys(STATES) }, { key: 'country', label: 'Country', of: r => countryOf(r.country) }]}
        total={r => `${count(r.length, 'purchase')}, ${dollars(sum(r, x => x.amount_usd))} for ${nrt(sum(r, x => x.nrt_amount))}`}
        columns={[
          { head: 'Buyer', sort: r => r.full_name.toLowerCase(), cell: r => <Two top={r.full_name} under={r.email} /> }, { head: 'State', phone: 'side', sort: r => r.state, cell: r => <Tag tone={STATES[r.state][1]}>{STATES[r.state][0]}</Tag> },
          { head: 'Paid', right: true, sort: r => Number(r.amount_usd), cell: r => <Two top={dollars(Number(r.amount_usd))} under={local(r)} /> }, { head: 'Gets', right: true, sort: r => Number(r.nrt_amount), cell: r => <b>{nrt(r.nrt_amount)}</b> }, { head: 'Bought', sort: r => r.created_at, cell: r => <span className="whitespace-nowrap">{when(r.created_at)}</span> },
        ]}
        open={r => { setError(''); setOpenId(r.id); }} openLabel={r => (r.state === 'unconfirmed' ? 'Check' : 'Open')} file={{ name: 'netreward-waitlist', head: ['Name', 'Email', 'Country', 'USD', 'Paid', 'Currency', 'NRT', 'State', 'Gateway', 'Reference', 'Bought'], row: r => [r.full_name, r.email, countryOf(r.country), Number(r.amount_usd), Number(r.amount_local), r.currency, Number(r.nrt_amount), STATES[r.state][0], r.gateway, r.gateway_reference, r.created_at] }}
        empty="Nobody has bought NRT on the waitlist yet." />}
      <Window open={!!p} close={() => setOpenId(null)} title="Pre-launch purchase" busy={busy}>
        {p && <>
          <div className="flex items-start justify-between gap-3"><Two top={p.full_name} under={when(p.created_at)} /><Tag tone={STATES[p.state][1]}>{STATES[p.state][0]}</Tag></div>
          {STATES[p.state][2] && <Note tone={p.state === 'unconfirmed' ? 'warn' : 'plain'}>{STATES[p.state][2]}</Note>}{p.notes && <Note tone="bad">{p.notes}</Note>}
          <Facts rows={[['Email', p.email, p.email], ['Country', countryOf(p.country)], ['Price', `${local(p)} (${dollars(Number(p.amount_usd))})`], ['Buyer gets', nrt(p.nrt_amount)], ['Paid with', p.gateway], ['Reference', p.gateway_reference, p.gateway_reference]]} />
          {error && <p role="alert" className={`text-sm ${ui.bad}`}>{error}</p>}
          {p.state !== 'credited' && <div className="flex flex-wrap gap-2 border-t border-glass-border pt-4">
            {p.state === 'unconfirmed' ? <button className={btn.good} disabled={busy} onClick={() => confirm(p)}>Confirm payment</button> : <button className={btn.soft} disabled={busy} onClick={() => undo(p)}>Undo confirmation</button>}
            {p.state === 'email_not_proven' && <button className={btn.strong} disabled={busy} onClick={() => vouch(p)}>Credit anyway</button>}
          </div>}
        </>}
      </Window>
    </div>
  );
}

/** What the landing page and the waitlist show. */
function Pages() {
  const { showToast } = useToastStore(), price = useTokenPrice(), [s, setS] = useState<Settings | null>(null), [saved, setSaved] = useState(''), [low, setLow] = useState(''), [high, setHigh] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  useEffect(() => {
    supabase.from('waitlist_settings').select('*').eq('id', 1).maybeSingle().then(({ data, error }) => {
      if (error) { setError(error.message); return; }
      // Nothing saved yet: start from defaults, so saving them creates the row.
      const x: Settings = data ?? { launch_date: null, is_active: true, min_purchase_usd: 10, max_purchase_usd: 1000 };
      setS(x); setLow(String(x.min_purchase_usd)); setHigh(String(x.max_purchase_usd)); setSaved(JSON.stringify([x, String(x.min_purchase_usd), String(x.max_purchase_usd)]));
    });
  }, []);
  if (!s) return error ? <Note tone="bad">{error}</Note> : <div className={`${ui.card} h-64 animate-pulse`} aria-label="Loading" />;
  const min = readNumber(low), max = readNumber(high), changed = JSON.stringify([s, low, high]) !== saved, past = !!s.launch_date && +new Date(s.launch_date) < Date.now();

  const save = async () => {
    setError('');
    const app_links = s.app_links && Object.fromEntries(Object.entries(s.app_links).map(([k, v]) => [k, v.trim()]).filter(([, v]) => v)), wrong = APPS.find(([k]) => app_links?.[k] && !/^https:\/\/[^\s<>"']{4,500}$/.test(app_links[k]));
    if (wrong) return setError(`The ${wrong[1]} link must be a full address that starts with https://`);
    if (!min || !max || min <= 0) return setError('Write the smallest and the largest purchase in dollars, above zero.');
    if (min > max) return setError('The smallest purchase cannot be more than the largest one.');
    setBusy(true);
    try {
      const next = { ...s, ...(app_links && { app_links }), min_purchase_usd: min, max_purchase_usd: max }, { error } = await supabase.from('waitlist_settings').upsert({ id: 1, ...next, nrt_price_usd: price, updated_at: new Date().toISOString() });
      if (error?.code === '23502') throw new Error('Saving without a date needs database script 37 first.');
      if (error) throw error;
      setS(next); setSaved(JSON.stringify([next, low, high])); showToast('Saved. Open pages follow within a minute.', 'success');
    } catch (e) { setError(message(e)); } finally { setBusy(false); }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-2 items-start">
      <section className={`${ui.card} p-5 space-y-4`}><h2 className="font-bold text-lg">Launch date</h2>
        <label className="block"><span className={ui.label}>Date and time, in your own time zone</span><input type="datetime-local" className={ui.input} value={localTime(s.launch_date)} onChange={e => setS({ ...s, launch_date: e.target.value ? new Date(e.target.value).toISOString() : null })} /></label>
        {past && <Note>This date has passed, so the countdown is over.</Note>}
        {s.launch_date ? <button className={ui.soft} onClick={() => setS({ ...s, launch_date: null })}>No date yet</button> : <p className="text-sm text-text-secondary">The pages show "Launch date coming soon".</p>}
      </section>
      <section className={`${ui.card} p-5 space-y-4`}><h2 className="font-bold text-lg">Pre-launch sale</h2>
        <label className="flex items-center justify-between gap-4 min-h-11 text-sm cursor-pointer"><span><b>Waitlist open</b><span className="block text-text-secondary">{s.is_active ? 'People can join and buy.' : 'The waitlist and the countdown are hidden.'}</span></span><input type="checkbox" role="switch" className="peer sr-only" checked={s.is_active} onChange={e => setS({ ...s, is_active: e.target.checked })} /><span aria-hidden="true" className="relative w-12 h-7 shrink-0 rounded-full bg-gray-500 peer-checked:bg-emerald-600 peer-focus-visible:ring-2 ring-offset-2 ring-accent-primary after:absolute after:top-1 after:left-1 after:w-5 after:h-5 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-5" /></label>
        <div className="grid grid-cols-2 gap-3"><label><span className={ui.label}>Smallest purchase ($)</span><input className={ui.input} inputMode="decimal" value={low} onChange={e => setLow(e.target.value)} /></label><label><span className={ui.label}>Largest purchase ($)</span><input className={ui.input} inputMode="decimal" value={high} onChange={e => setHigh(e.target.value)} /></label></div>
        <p className="text-sm text-text-secondary">The price is ${price} for 1 NRT, the same as in the app. {!!min && !!price && <>The smallest purchase gives {nrt(min / price)}.</>}</p>
      </section>
      <section className={`${ui.card} p-5 lg:col-span-2`}><h2 className="font-bold text-lg">App downloads</h2><p className="text-sm text-text-secondary mt-1">{s.app_links ? 'Paste the link when an app is published. The landing page then shows a download button. Empty shows "Coming soon".' : 'Run database script 38 first. Until then the landing page shows "Coming soon" for every app.'}</p>
        {s.app_links && <div className="grid sm:grid-cols-2 gap-4 mt-4">{APPS.map(([key, name, example]) => <label key={key}><span className="flex justify-between text-xs font-bold text-text-secondary mb-1.5">{name}<span className={s.app_links![key]?.trim() ? ui.good : 'font-medium'}>{s.app_links![key]?.trim() ? 'Download button' : 'Coming soon'}</span></span><input type="url" className={ui.input} placeholder={example} value={s.app_links![key] ?? ''} onChange={e => setS({ ...s, app_links: { ...s.app_links, [key]: e.target.value } })} /></label>)}</div>}
      </section>
      <div className="lg:col-span-2 flex flex-wrap items-center gap-3"><button className={ui.strong} disabled={busy || !changed} onClick={save}>{busy ? 'Saving' : 'Save changes'}</button>{error ? <p role="alert" className={`text-sm font-bold ${ui.bad}`}>{error}</p> : changed && <span className="text-sm text-text-secondary">Not saved yet</span>}</div>
    </div>
  );
}
