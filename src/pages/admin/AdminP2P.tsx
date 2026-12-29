import { useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, FileText, Send } from 'lucide-react';
import { btn, Chat, Facts, Kind, List, Note, PageHead, Stats, Tabs, Tag, Two, Window, type Tone } from '@/components/admin/list';
import { byIds, count, countryOf, loadAll, sum, useRows, words, type Rows } from '@/lib/adminList';
import { confirmAction } from '@/lib/confirm';
import { readableId } from '@/lib/readableId';
import { supabase } from '@/lib/supabase';
import { daysAgo, dollars, message, nrt, ui, when } from '@/lib/treasury';
import { useAuthStore } from '@/stores/useAuthStore';
import { useToastStore } from '@/stores/useToastStore';
import { usePageTitle } from '@/hooks/usePageTitle';

interface Person { id: string; email: string; display_name: string | null; country: string | null }
interface Trade { id: string; offer_id: string | null; seller_id: string; buyer_id: string; nrt_amount: number; fiat_amount: number; payment_method: string | null; status: string; proof_url: string | null; created_at: string; updated_at: string | null; buyer?: Person; seller?: Person }
interface Dispute { id: string; user_id: string | null; order_id: string | null; trade_id: string | null; reason: string | null; description: string | null; status: string; created_at: string; trade: Trade | null; opener?: Person; messages: { who: string; mine: boolean; text: string; at: string }[] }
interface Offer { id: string; user_id: string; type: string; nrt_amount: number; price_per_nrt: number; min_limit: number | null; max_limit: number | null; payment_methods: string[] | null; status: string; country: string | null; created_at: string; owner?: Person }
interface Account { id: string; user_id: string; provider: string | null; account_name: string | null; account_number: string | null; is_verified: boolean | null; created_at: string; owner?: Person }

const TRADE: Record<string, [string, Tone]> = { pending: ['Waiting for the seller', 'warn'], accepted: ['Waiting for payment', 'warn'], paid: ['Paid, not released', 'warn'], disputed: ['In dispute', 'bad'], completed: ['Finished', 'good'], cancelled: ['Cancelled', 'plain'] };
const DISPUTE: Record<string, [string, Tone]> = { open: ['New', 'bad'], investigating: ['Being checked', 'warn'], escalated: ['Escalated', 'bad'], resolved: ['Decided', 'good'], dismissed: ['Dismissed', 'plain'] };
const LOCKED = ['accepted', 'paid', 'disputed'], RUNNING = ['pending', ...LOCKED];
const label = (map: Record<string, [string, Tone]>) => (s: string) => map[s]?.[0] ?? words(s);
const State = ({ map, s }: { map: Record<string, [string, Tone]>; s: string }) => <Tag tone={map[s]?.[1] ?? 'plain'}>{label(map)(s)}</Tag>;
const called = (p?: Person) => p?.display_name || p?.email || 'Deleted account';
const Who = ({ p }: { p?: Person }) => <Two top={called(p)} under={p?.display_name ? p.email : undefined} />;
const people = (ids: (string | null | undefined)[]) => byIds<Person>(ids, part => supabase.from('users').select('id, email, display_name, country').in('id', part));

const loadTrades = async (): Promise<Trade[]> => {
  const rows = await loadAll<Trade>((a, b) => supabase.from('p2p_orders').select('*').order('created_at', { ascending: false }).order('id').range(a, b));
  const by = await people(rows.flatMap(t => [t.buyer_id, t.seller_id]));
  return rows.map(t => ({ ...t, buyer: by.get(t.buyer_id), seller: by.get(t.seller_id) }));
};
const loadDisputes = async (): Promise<Dispute[]> => {
  const rows = await loadAll<any>((a, b) => supabase.from('p2p_disputes').select('*, dispute_messages(*), p2p_orders(*)').order('created_at', { ascending: false }).order('id').range(a, b));
  const by = await people(rows.flatMap(d => [d.user_id, d.p2p_orders?.buyer_id, d.p2p_orders?.seller_id]));
  return rows.map(d => ({
    ...d, opener: by.get(d.user_id), trade: d.p2p_orders ? { ...d.p2p_orders, buyer: by.get(d.p2p_orders.buyer_id), seller: by.get(d.p2p_orders.seller_id) } : null,
    messages: [...(d.dispute_messages ?? [])].sort((a: any, b: any) => a.created_at.localeCompare(b.created_at)).map((m: any) => ({
      who: m.sender_type === 'admin' ? 'Admin' : `${called(by.get(m.sender_id))}${m.sender_id === d.p2p_orders?.buyer_id ? ' (buyer)' : m.sender_id === d.p2p_orders?.seller_id ? ' (seller)' : ''}`,
      mine: m.sender_type === 'admin', text: m.message ?? '', at: when(m.created_at),
    })),
  }));
};
const loadOffers = async (): Promise<Offer[]> => {
  const rows = await loadAll<Offer>((a, b) => supabase.from('p2p_offers').select('*').order('created_at', { ascending: false }).order('id').range(a, b));
  const by = await people(rows.map(o => o.user_id));
  return rows.map(o => ({ ...o, owner: by.get(o.user_id) }));
};
const loadAccounts = async (): Promise<Account[]> => {
  const rows = await loadAll<Account>((a, b) => supabase.from('payment_accounts').select('*').order('created_at', { ascending: false }).order('id').range(a, b));
  const by = await people(rows.map(o => o.user_id));
  return rows.map(o => ({ ...o, owner: by.get(o.user_id) }));
};

export default function AdminP2P() {
  usePageTitle('Admin — P2P');
  const [params, setParams] = useSearchParams();
  const tab = (['disputes', 'trades', 'offers', 'accounts'].find(t => t === params.get('tab')) ?? 'disputes') as 'disputes' | 'trades' | 'offers' | 'accounts';
  const disputes = useRows(loadDisputes, ['p2p_disputes', 'p2p_orders']), trades = useRows(loadTrades, ['p2p_orders']);
  const go = (t: string, q = '') => setParams(q ? { tab: t, q } : { tab: t }, { replace: true });
  const open = (disputes.rows ?? []).filter(d => !['resolved', 'dismissed'].includes(d.status)), all = trades.rows ?? [], locked = all.filter(t => LOCKED.includes(t.status));
  const reload = () => { void disputes.reload(); void trades.reload(); };
  return (
    <div className="space-y-5">
      <PageHead title="P2P Management" sub="People buy and sell NRT with each other. The NRT is locked during a trade, and you decide when they disagree." busy={disputes.busy || trades.busy} reload={reload} />
      <Stats ready={!!disputes.rows && !!trades.rows} items={[
        { label: 'Disputes to decide', value: String(open.length), warn: open.length > 0, note: open.length ? `Oldest: ${daysAgo(open.at(-1)!.created_at)}` : 'Nothing to do', pick: () => go('disputes') },
        { label: 'Running trades', value: String(all.filter(t => RUNNING.includes(t.status)).length), pick: () => go('trades') },
        { label: 'Locked in trades', value: nrt(sum(locked, t => t.nrt_amount)), note: count(locked.length, 'trade') },
        { label: 'Traded in 30 days', value: nrt(sum(all.filter(t => t.status === 'completed' && Date.now() - +new Date(t.created_at) < 30 * 864e5), t => t.nrt_amount)), note: 'Finished trades' },
      ]} />
      <Tabs label="P2P" on={tab} pick={k => go(k)} items={[['disputes', 'Disputes', open.length], ['trades', 'Trades'], ['offers', 'Offers'], ['accounts', 'Payment accounts']]} />
      {tab === 'disputes' && <Disputes data={disputes} reload={reload} />}
      {tab === 'trades' && <Trades data={trades} reload={reload} start={params.get('q') ?? ''} key={params.get('q')} />}
      {tab === 'offers' && <Offers />}
      {tab === 'accounts' && <Accounts />}
    </div>
  );
}

function Proof({ path }: { path: string }) {
  const { showToast } = useToastStore();
  return <button className={btn.soft} onClick={async () => {
    const { data, error } = await supabase.storage.from('p2p-proofs').createSignedUrl(path, 600);
    if (error || !data) return showToast('Could not open the proof of payment.', 'error');
    window.open(data.signedUrl, '_blank', 'noopener');
  }}><FileText size={16} aria-hidden="true" />Proof of payment</button>;
}
const tradeFacts = (t: Trade): [string, ReactNode, string?][] => [
  ['Trade', readableId('TRD', t.id), t.id], ['State', <State key="s" map={TRADE} s={t.status} />], ['Buyer', called(t.buyer), t.buyer?.email], ['Seller', called(t.seller), t.seller?.email],
  ['NRT', `${nrt(t.nrt_amount)}${LOCKED.includes(t.status) ? ', locked' : ''}`], ['Price of the trade', dollars(Number(t.fiat_amount))], ['Paid with', t.payment_method], ['Started', when(t.created_at)],
];

function Disputes({ data, reload }: { data: Rows<Dispute>; reload: () => void }) {
  const { showToast } = useToastStore(), me = useAuthStore(s => s.user?.id);
  const [openId, setOpenId] = useState<string | null>(null), [reply, setReply] = useState(''), [why, setWhy] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const d = data.rows?.find(x => x.id === openId) ?? null, done = !!d && ['resolved', 'dismissed'].includes(d.status);
  const run = async (what: () => PromiseLike<{ error: { message: string } | null }>, ok: string) => {
    setBusy(true); const { error: e } = await what(); setBusy(false);
    if (e) { showToast(message(e), 'error'); return false; }
    showToast(ok, 'success'); reload(); return true;
  };
  const send = async () => { if (d && reply.trim() && await run(() => supabase.from('dispute_messages').insert({ dispute_id: d.id, sender_type: 'admin', sender_id: me, message: reply.trim() }), 'Message sent to both people.')) setReply(''); };
  const decide = async (outcome: 'release' | 'refund') => {
    if (!d) return;
    if (why.trim().length < 5) return setError('Explain your decision. Both people read it.');
    setError('');
    const amount = d.trade ? nrt(d.trade.nrt_amount) : 'The NRT', to = outcome === 'release' ? d.trade?.buyer : d.trade?.seller;
    if (!(await confirmAction({ title: outcome === 'release' ? 'Give the NRT to the buyer?' : 'Return the NRT to the seller?', message: 'This decides the dispute and is final.', details: [['Amount', amount], ['Goes to', called(to)]], confirmLabel: outcome === 'release' ? 'Give to buyer' : 'Return to seller', danger: true }))) return;
    if (await run(() => supabase.rpc('resolve_p2p_dispute', { p_dispute_id: d.id, p_outcome: outcome, p_summary: why.trim() }), 'Dispute decided.')) setOpenId(null);
  };
  return <>
    <List data={data} name="Disputes" id={x => x.id} hint="Trade number or person" date={x => x.created_at}
      find={x => [x.opener?.email, x.trade?.buyer?.email, x.trade?.seller?.email, called(x.trade?.buyer), called(x.trade?.seller), x.reason]} ids={x => [x.order_id, x.trade_id, x.id]}
      filters={[{ key: 'status', label: 'Status', of: x => x.status, names: label(DISPUTE), order: Object.keys(DISPUTE) }, { key: 'country', label: 'Country', of: x => countryOf(x.opener?.country) }]}
      total={x => count(x.length, 'dispute')}
      columns={[
        { head: 'Trade', cell: x => <Two top={readableId('TRD', x.order_id ?? x.trade_id)} under={words(x.reason)} /> },
        { head: 'Status', phone: 'side', sort: x => x.status, cell: x => <State map={DISPUTE} s={x.status} /> },
        { head: 'Buyer', cell: x => <Who p={x.trade?.buyer} /> }, { head: 'Seller', cell: x => <Who p={x.trade?.seller} /> },
        { head: 'Amount', right: true, sort: x => Number(x.trade?.nrt_amount ?? 0), cell: x => <b>{x.trade ? nrt(x.trade.nrt_amount) : '–'}</b> },
        { head: 'Opened', sort: x => x.created_at, cell: x => when(x.created_at) },
      ]}
      open={x => { setOpenId(x.id); setReply(''); setWhy(''); setError(''); }}
      file={{ name: 'netreward-p2p-disputes', head: ['Trade', 'Status', 'Reason', 'Text', 'Buyer', 'Seller', 'NRT', 'Opened'], row: x => [readableId('TRD', x.order_id ?? x.trade_id), x.status, x.reason, x.description, x.trade?.buyer?.email, x.trade?.seller?.email, x.trade?.nrt_amount, x.created_at] }}
      empty="No disputes. Trades are going well." />
    <Window open={!!d} close={() => setOpenId(null)} title={`Dispute about ${readableId('TRD', d?.order_id ?? d?.trade_id)}`} busy={busy} wide>
      {d && <>
        <p className="flex flex-wrap items-center gap-3"><State map={DISPUTE} s={d.status} /><span className="text-sm text-text-secondary">Opened by {called(d.opener)}, {when(d.created_at)}</span></p>
        <Note><b>{words(d.reason)}</b>{d.description ? `: ${d.description}` : ''}</Note>
        {d.trade ? <Facts rows={tradeFacts(d.trade)} /> : <Note tone="bad">The trade is not linked to this dispute, so no NRT moves when you decide it.</Note>}
        {d.trade?.proof_url && <Proof path={d.trade.proof_url} />}
        <section><h3 className="font-bold mb-2">Messages</h3><Chat items={d.messages} /></section>
        {!done && <>
          <div><label className={ui.label} htmlFor="d-reply">Message to both people</label><div className="flex gap-2"><input id="d-reply" maxLength={2000} className={ui.input} value={reply} onChange={e => setReply(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') void send(); }} /><button className={btn.soft} disabled={busy || !reply.trim()} onClick={send}><Send size={16} aria-hidden="true" />Send</button></div></div>
          {d.status === 'open' && <button className={btn.soft} disabled={busy} onClick={() => run(() => supabase.from('p2p_disputes').update({ status: 'investigating' }).eq('id', d.id), 'Marked as being checked.')}>Mark as being checked</button>}
          <section className="border-t border-glass-border pt-4 space-y-3"><h3 className="font-bold">Your decision</h3>
            <div><label className={ui.label} htmlFor="d-why">Reason, both people read it</label><textarea id="d-why" rows={3} maxLength={2000} className={`${ui.input} py-3`} value={why} onChange={e => { setWhy(e.target.value); setError(''); }} /></div>
            {error && <p role="alert" className={`text-sm ${ui.bad}`}>{error}</p>}
            <div className="flex flex-wrap gap-2 justify-end"><button className={btn.bad} disabled={busy} onClick={() => decide('refund')}>Return NRT to the seller</button><button className={btn.good} disabled={busy} onClick={() => decide('release')}>Give NRT to the buyer</button></div>
          </section>
        </>}
      </>}
    </Window>
  </>;
}

// Only before payment. A trade that is paid or in dispute is decided under Disputes.
const canCancel = (t: { status: string }) => t.status === 'pending' || t.status === 'accepted';
function Trades({ data, reload, start }: { data: Rows<Trade>; reload: () => void; start: string }) {
  const { showToast } = useToastStore();
  const [openId, setOpenId] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const t = data.rows?.find(x => x.id === openId) ?? null;
  const cancel = async (x: Trade) => {
    if (!(await confirmAction({ title: `Cancel trade ${readableId('TRD', x.id)}?`, message: `${nrt(x.nrt_amount)} goes back to the seller, ${called(x.seller)}. Make sure ${called(x.buyer)} has not paid. This is final.`, confirmLabel: 'Cancel trade', cancelLabel: 'Keep trade', danger: true }))) return;
    setBusy(true);
    try {
      // The buyer may have paid since this list was loaded, and the server lets an admin cancel a paid trade too.
      const { data: now, error: readError } = await supabase.from('p2p_orders').select('status').eq('id', x.id).single();
      if (readError) throw readError;
      if (!canCancel(now)) throw new Error(`This trade is now "${label(TRADE)(now.status)}". It was not cancelled.`);
      const { error } = await supabase.rpc('cancel_p2p_order', { p_order_id: x.id });
      if (error) throw error;
      showToast('Trade cancelled. The NRT is back with the seller.', 'success'); setOpenId(null);
    } catch (e) { showToast(message(e), 'error'); }
    finally { setBusy(false); reload(); }
  };
  return <>
    <List data={data} name="Trades" id={x => x.id} hint="Trade or offer number, or person" start={start} date={x => x.created_at}
      find={x => [x.buyer?.email, x.seller?.email, called(x.buyer), called(x.seller), x.payment_method]} ids={x => [x.id, x.offer_id]}
      filters={[{ key: 'status', label: 'Status', of: x => x.status, names: label(TRADE), order: Object.keys(TRADE) }, { key: 'country', label: 'Country of the seller', of: x => countryOf(x.seller?.country) }]}
      total={x => `${count(x.length, 'trade')}, ${nrt(sum(x, y => y.nrt_amount))}`}
      columns={[
        { head: 'Trade', cell: x => <Two top={readableId('TRD', x.id)} under={x.offer_id ? `Offer ${readableId('OFR', x.offer_id)}` : undefined} /> },
        { head: 'Status', phone: 'side', sort: x => x.status, cell: x => <State map={TRADE} s={x.status} /> },
        { head: 'Buyer', cell: x => <Who p={x.buyer} /> }, { head: 'Seller', cell: x => <Who p={x.seller} /> },
        { head: 'Amount', right: true, sort: x => Number(x.nrt_amount), cell: x => <Two top={nrt(x.nrt_amount)} under={dollars(Number(x.fiat_amount))} /> },
        { head: 'Started', sort: x => x.created_at, cell: x => when(x.created_at) },
      ]}
      open={x => setOpenId(x.id)}
      file={{ name: 'netreward-p2p-trades', head: ['Trade', 'Offer', 'Buyer', 'Seller', 'NRT', 'US dollars', 'Paid with', 'Status', 'Started'], row: x => [readableId('TRD', x.id), readableId('OFR', x.offer_id), x.buyer?.email, x.seller?.email, x.nrt_amount, x.fiat_amount, x.payment_method, x.status, x.created_at] }}
      empty="No trades yet." />
    <Window open={!!t} close={() => setOpenId(null)} title={`Trade ${readableId('TRD', t?.id)}`} busy={busy}>
      {t && <><Facts rows={tradeFacts(t)} /><div className="flex flex-wrap gap-2 justify-end">{t.proof_url && <Proof path={t.proof_url} />}{canCancel(t) && <button className={btn.bad} disabled={busy} onClick={() => cancel(t)}>{busy ? 'Cancelling' : 'Cancel trade'}</button>}</div>{t.status === 'paid' && <Note>The buyer says it is paid. Only the seller, or a dispute, can release the NRT.</Note>}</>}
    </Window>
  </>;
}

function Offers() {
  const data = useRows(loadOffers, ['p2p_offers']);
  return <List data={data} name="Offers" id={x => x.id} hint="Offer number or person" date={x => x.created_at}
    find={x => [x.owner?.email, called(x.owner), ...(x.payment_methods ?? [])]} ids={x => [x.id]}
    filters={[{ key: 'type', label: 'Kind', of: x => x.type, names: { buy: 'Buys NRT', sell: 'Sells NRT' } }, { key: 'status', label: 'Status', of: x => x.status, names: words }, { key: 'country', label: 'Country', of: x => countryOf(x.country ?? x.owner?.country) }]}
    total={x => `${count(x.length, 'offer')}, ${nrt(sum(x, y => y.nrt_amount))}`}
    columns={[
      { head: 'Person', cell: x => <Two top={called(x.owner)} under={`${readableId('OFR', x.id)}${x.owner?.display_name ? `, ${x.owner.email}` : ''}`} /> },
      { head: 'Status', phone: 'side', sort: x => x.status, cell: x => <Tag tone={x.status === 'active' ? 'good' : 'plain'}>{words(x.status)}</Tag> },
      { head: 'Kind', cell: x => <Kind>{x.type === 'buy' ? 'Buys NRT' : 'Sells NRT'}</Kind> },
      { head: 'Amount', right: true, sort: x => Number(x.nrt_amount), cell: x => <b>{nrt(x.nrt_amount)}</b> },
      { head: 'Price for 1 NRT', right: true, sort: x => Number(x.price_per_nrt), cell: x => `$${Number(x.price_per_nrt).toLocaleString('en-US', { maximumFractionDigits: 6 })}` },
      { head: 'Per trade', cell: x => (!Number(x.min_limit) && !Number(x.max_limit) ? 'Any amount' : `${nrt(x.min_limit ?? 0)} to ${Number(x.max_limit) ? nrt(x.max_limit!) : 'any amount'}`) },
      { head: 'Paid with', cell: x => x.payment_methods?.join(', ') || '–' },
      { head: 'Made', sort: x => x.created_at, cell: x => when(x.created_at) },
    ]}
    file={{ name: 'netreward-p2p-offers', head: ['Offer', 'Person', 'Kind', 'NRT', 'US dollars for 1 NRT', 'Least', 'Most', 'Paid with', 'Status', 'Made'], row: x => [readableId('OFR', x.id), x.owner?.email, x.type, x.nrt_amount, x.price_per_nrt, x.min_limit, x.max_limit, x.payment_methods?.join(', '), x.status, x.created_at] }}
    empty="No offers yet." />;
}

function Accounts() {
  const data = useRows(loadAccounts);
  const [seen, setSeen] = useState('');
  return <List data={data} name="Payment accounts" id={x => x.id} hint="Person, bank or name on the account" date={x => x.created_at}
    find={x => [x.owner?.email, called(x.owner), x.provider, x.account_name, x.account_number]} ids={x => [x.id]}
    filters={[{ key: 'bank', label: 'Bank', of: x => x.provider || 'Unknown' }, { key: 'country', label: 'Country', of: x => countryOf(x.owner?.country) }]}
    total={x => count(x.length, 'account')}
    columns={[
      { head: 'Person', cell: x => <Who p={x.owner} /> },
      { head: 'Checked', phone: 'side', cell: x => <Tag tone={x.is_verified ? 'good' : 'plain'}>{x.is_verified ? 'Checked' : 'Not checked'}</Tag> },
      { head: 'Bank', sort: x => x.provider ?? '', cell: x => <b>{x.provider || '–'}</b> }, { head: 'Name on the account', cell: x => x.account_name || '–' },
      { head: 'Number', cell: x => <span className="inline-flex items-center gap-1 tabular-nums">{seen === x.id ? x.account_number : `•••• ${x.account_number?.slice(-4) ?? ''}`}<button className="p-2.5 text-text-secondary hover:text-accent-primary" aria-label={seen === x.id ? 'Hide the number' : 'Show the number'} onClick={() => setSeen(s => (s === x.id ? '' : x.id))}>{seen === x.id ? <EyeOff size={16} /> : <Eye size={16} />}</button></span> },
      { head: 'Added', sort: x => x.created_at, cell: x => when(x.created_at) },
    ]}
    empty="Nobody has added a payment account yet." />;
}
