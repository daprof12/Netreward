import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertTriangle, ArrowLeftRight, Banknote, CheckCircle2, LayoutDashboard, Pencil, Plus, RefreshCw, Send, Settings2 } from 'lucide-react';
import { TimeChart, type Series } from '@/components/admin/MoneyOverview';
import Forms, { type Dialog } from '@/components/admin/treasury/Forms';
import Movements from '@/components/admin/treasury/Movements';
import Payouts from '@/components/admin/treasury/Payouts';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useLive } from '@/lib/liveSync';
import { SOURCES, cash, daysAgo, dollars, message, nrt, treasuryApi, ui, when, type CashAccount, type Treasury } from '@/lib/treasury';
import { useCan } from '@/stores/useAdminAccess';

const TABS = [['overview', 'Overview', LayoutDashboard], ['accounts', 'Cash accounts', Banknote], ['movements', 'Movements', ArrowLeftRight], ['payouts', 'Payouts', Send]] as const;
const FLOW: Series[] = [{ key: 'in', name: 'Came back', color: '#059669' }, { key: 'out', name: 'Went out', color: '#eb6834' }];
const PERIODS = [[30, '30 days'], [90, '90 days'], [365, '1 year']] as const;
const many = (n: number, one: string, more: string) => `${n.toLocaleString()} ${n === 1 ? one : more}`;

/** The NRT reserve, the cash to pay people with, and everything that moved. */
export default function AdminTreasury() {
  usePageTitle('Admin: Treasury');
  const [q, setQ] = useSearchParams();
  const tab = TABS.find(t => t[0] === q.get('tab'))?.[0] ?? 'overview';
  const [days, setDays] = useState(30);
  const [data, setData] = useState<Treasury | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);
  const [version, setVersion] = useState(0);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const owner = useCan('owner');
  const turn = useRef(0);

  const load = useCallback(async () => {
    const mine = ++turn.current;
    setBusy(true);
    try { const d = await treasuryApi.overview(days); if (mine === turn.current) { setData(d); setError(''); } }
    catch (e) { if (mine === turn.current) setError(message(e)); }
    finally { if (mine === turn.current) setBusy(false); }
  }, [days]);
  useEffect(() => { void load(); }, [load]);
  const again = () => { void load(); setVersion(v => v + 1); };
  useLive(['withdrawal_requests', 'transactions', 'waitlist_pre_purchases'], again);
  useEffect(() => { document.getElementById(`tab-${tab}`)?.scrollIntoView({ block: 'nearest', inline: 'center' }); }, [tab]);
  const keys = (e: React.KeyboardEvent) => { const i = TABS.findIndex(t => t[0] === tab), n = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : -1; if (TABS[n]) { setQ({ tab: TABS[n][0] }); document.getElementById(`tab-${TABS[n][0]}`)?.focus(); } };

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div><h1 className="text-2xl font-black">Treasury Management</h1><p className="text-sm text-text-secondary mt-1">What NetReward holds, what it still has to pay, and everything that moved.</p></div>
        <button className={`${ui.soft} shrink-0`} onClick={again} disabled={busy} aria-label="Load again"><RefreshCw size={16} className={busy ? 'animate-spin' : ''} /><span className="hidden sm:inline">Refresh</span></button>
      </div>
      <div role="tablist" aria-label="Treasury" onKeyDown={keys} className="flex gap-1 overflow-x-auto overflow-y-hidden [scrollbar-width:none] border-b border-glass-border -mx-4 px-4 md:mx-0 md:px-0">
        {TABS.map(([k, l, I]) => <button key={k} id={`tab-${k}`} role="tab" aria-selected={tab === k} tabIndex={tab === k ? 0 : -1} onClick={() => setQ({ tab: k })} className={`flex items-center gap-2 min-h-12 px-3 text-sm font-bold whitespace-nowrap border-b-2 ${tab === k ? 'border-accent-primary text-text-primary' : 'border-transparent text-text-secondary hover:text-text-primary'}`}><I size={16} />{l}</button>)}
      </div>
      {error && <div role="alert" className="flex flex-wrap items-center gap-3 p-4 rounded-xl border border-red-500/40 bg-red-500/10 text-sm"><span className="flex-1 min-w-52">{error}{data && ' The figures below are from before.'}</span><button className="font-bold underline min-h-11" onClick={again}>Try again</button></div>}
      <div role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === 'movements' ? <Movements accounts={data?.accounts ?? []} account={q.get('account') ?? ''} setAccount={v => setQ(v ? { tab: 'movements', account: v } : { tab: 'movements' })} version={version} />
          : tab === 'payouts' ? <Payouts version={version} />
          : !data ? !error && <div className="space-y-4" aria-label="Loading">{[0, 1, 2].map(i => <div key={i} className={`${ui.card} h-40 animate-pulse`} />)}</div>
          : tab === 'accounts' ? <Accounts d={data} open={setDialog} /> : <Overview d={data} owner={owner} days={days} setDays={setDays} open={setDialog} />}
      </div>
      <Forms dialog={dialog} reserve={data?.reserve ?? null} close={() => setDialog(null)} saved={again} />
    </div>
  );
}

const Row = ({ label, note, value, to }: { label: string; note?: ReactNode; value: ReactNode; to?: string }) => {
  const body = <><span className="text-sm min-w-0">{label}{note && <span className="block text-xs text-text-secondary">{note}</span>}</span><span className="font-bold text-sm text-right tabular-nums">{value}</span></>;
  const look = 'flex items-start justify-between gap-4 py-3 border-t border-glass-border first:border-0 first:pt-0 last:pb-0';
  return to ? <Link to={to} className={`${look} hover:underline`}>{body}</Link> : <div className={look}>{body}</div>;
};

/** What an admin should act on, most serious first. */
function alerts(d: Treasury) {
  const list: { text: string; more: string; to: string; go: string; bad: boolean }[] = [];
  const due = d.due.waitlist + d.due.prizes + d.due.creators, r = d.reserve;
  if (!r) list.push({ bad: true, text: 'There is no NRT reserve', more: 'Purchases and rewards cannot be paid out.', to: '/admin/config/token', go: 'Token Config' });
  else if (due > r.nrt) list.push({ bad: true, text: 'The reserve is too small', more: `It still has to pay ${nrt(due)}, and holds ${nrt(r.nrt)}.`, to: '?tab=movements&account=nrt', go: 'See what moved' });
  else if (r.lowAt && r.nrt < r.lowAt) list.push({ bad: false, text: 'The NRT reserve runs low', more: `${nrt(r.nrt)} left. Your limit is ${nrt(r.lowAt)}.`, to: '?tab=movements&account=nrt', go: 'See what moved' });
  for (const c of d.cash) if (c.waiting > c.have) list.push({ bad: true, text: `Not enough ${c.currency} for the waiting withdrawals`, more: `${cash(c.waiting - c.have, c.currency)} is missing for ${many(c.requests, 'request', 'requests')}.`, to: '?tab=accounts', go: 'Cash accounts' });
  for (const a of d.accounts) if (a.counted && a.lowAt && a.balance < a.lowAt) list.push({ bad: false, text: `${a.name} in ${a.currency} runs low`, more: `${cash(a.balance, a.currency)} left. Your limit is ${cash(a.lowAt, a.currency)}.`, to: '?tab=accounts', go: 'Cash accounts' });
  if (d.waiting.since && Date.now() - +new Date(d.waiting.since) > 3 * 864e5) list.push({ bad: false, text: 'A withdrawal waits for more than 3 days', more: `Asked ${daysAgo(d.waiting.since)}.`, to: '/admin/withdrawals', go: 'Decide it' });
  return list.sort((a, b) => +b.bad - +a.bad);
}

function lasts(d: Treasury, free: number) {
  if (!(d.spent30 > 0)) return 'Nothing was paid from it in the last 30 days.';
  const n = free / (d.spent30 / 30);
  return n > 3650 ? 'At the pace of the last 30 days it lasts for more than 10 years.' : `At the pace of the last 30 days it lasts for about ${n >= 730 ? `${Math.round(n / 365)} years` : n >= 60 ? `${Math.round(n / 30)} months` : many(Math.max(0, Math.round(n)), 'day', 'days')}.`;
}

function Overview({ d, owner, days, setDays, open }: { d: Treasury; owner: boolean; days: number; setDays: (n: number) => void; open: (x: Dialog) => void }) {
  const r = d.reserve, due = d.due.waitlist + d.due.prizes + d.due.creators, free = Math.max(0, (r?.nrt ?? 0) - due), list = alerts(d);
  const people = d.held.wallets + d.held.unclaimed + d.held.campaigns + d.held.trades + d.held.withdrawals;
  const part = r?.nrt ? Math.min(100, (due / r.nrt) * 100) : 0;
  const known = d.cash.filter(c => c.usd != null), total = known.reduce((s, c) => s + Number(c.usd), 0), unknown = d.cash.filter(c => c.usd == null && c.have > 0).map(c => c.currency);
  const time = (at: string) => new Date(at).toLocaleDateString([], d.unit === 'month' ? { month: 'short', year: '2-digit' } : { day: 'numeric', month: 'short' });
  return (
    <div className="space-y-5">
      {list.length ? (
        <ul className="space-y-2" aria-label="Needs attention">{list.map(a => (
          <li key={a.text} className={`flex flex-wrap items-center gap-x-3 gap-y-1 p-4 rounded-xl border text-sm ${a.bad ? 'border-red-500/40 bg-red-500/10' : 'border-amber-500/40 bg-amber-500/10'}`}>
            <AlertTriangle size={18} className={`shrink-0 ${a.bad ? ui.bad : ui.warn}`} /><span className="flex-1 min-w-52"><b>{a.text}</b><span className="block">{a.more}</span></span><Link to={a.to} className="font-bold underline py-2">{a.go}</Link>
          </li>))}</ul>
      ) : <p className={`flex items-center gap-2 text-sm font-bold ${ui.good}`}><CheckCircle2 size={18} />Everything that has to be paid is covered.</p>}

      <div className="grid lg:grid-cols-3 gap-5">
        <section className={`${ui.card} p-5 lg:col-span-2`} aria-label="NRT reserve">
          <h2 className="text-sm text-text-secondary">NRT reserve</h2>
          <p className="text-3xl md:text-4xl font-black mt-1 tabular-nums break-words">{r ? nrt(r.nrt) : 'None'}</p>
          <p className="text-sm text-text-secondary mt-1">{r && d.rate > 0 && <>About {dollars(r.nrt * d.rate)} at the price in the app. </>}{r && <>Last changed {when(r.updated)}.</>}</p>
          <div className="mt-5 h-2.5 rounded-full bg-emerald-600 overflow-hidden flex" role="img" aria-label={`${part.toFixed(part < 1 ? 2 : 0)}% of the reserve still has to be paid`}>{due > 0 && <span className="h-full bg-orange-500 border-r-2 border-bg-card min-w-1.5" style={{ width: `${part}%` }} />}</div>
          <div className="grid sm:grid-cols-2 gap-4 mt-4 text-sm">
            <div><p className="flex items-center gap-2 text-text-secondary"><span className="w-2.5 h-2.5 rounded-sm bg-orange-500" />Still to pay</p><p className="font-bold tabular-nums">{nrt(due)}</p><p className="text-xs text-text-secondary">{due ? ([['waitlist purchases', d.due.waitlist], ['leaderboard prizes', d.due.prizes], ['creators', d.due.creators]] as const).filter(x => x[1] > 0).map(x => `${x[0]} ${nrt(x[1])}`).join(', ') : 'No open waitlist purchases, prizes or creator payments.'}</p></div>
            <div><p className="flex items-center gap-2 text-text-secondary"><span className="w-2.5 h-2.5 rounded-sm bg-emerald-600" />Free</p><p className="font-bold tabular-nums">{nrt(free)}</p><p className="text-xs text-text-secondary">{lasts(d, free)}</p></div>
          </div>
          <div className="flex flex-wrap gap-2 mt-5">
            {owner && r && <button className={ui.soft} onClick={() => open({ kind: 'reserve' })}><Pencil size={16} />Correct balance</button>}
            {r && <button className={ui.soft} onClick={() => open({ kind: 'limit', account: null })}><Settings2 size={16} />{r.lowAt ? `Warns below ${nrt(r.lowAt)}` : 'Set a warning'}</button>}
          </div>
          <p className="text-xs text-text-secondary mt-4">This is the count that the app keeps. It is not read from the Solana wallet, so compare the two now and then.{d.mint && <> <a className="underline font-bold" href={`https://explorer.solana.com/address/${encodeURIComponent(d.mint)}`} target="_blank" rel="noopener noreferrer">See the token on Solana</a></>}</p>
        </section>

        <section className={`${ui.card} p-5`} aria-label="NRT that belongs to people">
          <h2 className="font-bold">NRT that belongs to people</h2>
          <p className="text-2xl font-black mt-1 mb-4 tabular-nums break-words">{nrt(people)}</p>
          <Row label="In wallets" value={nrt(d.held.wallets)} to="/admin/wallets" />
          <Row label="In campaign budgets" value={nrt(d.held.campaigns)} to="/admin/campaigns" />
          <Row label="Held for P2P trades" value={nrt(d.held.trades)} to="/admin/p2p" />
          <Row label="Waiting withdrawals" note={d.waiting.since ? `${many(d.waiting.count, 'request', 'requests')}, oldest asked ${daysAgo(d.waiting.since)}` : 'None'} value={nrt(d.held.withdrawals)} to="/admin/withdrawals" />
          <Row label="Earned, not collected" value={nrt(d.held.unclaimed)} />
        </section>
      </div>

      <section className={`${ui.card} p-5`} aria-label="Cash">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div><h2 className="font-bold">Cash for payouts</h2><p className="text-sm text-text-secondary">{known.length > 0 && <>Together about {dollars(total)}. </>}{unknown.length > 0 && `Without ${unknown.join(', ')}, which has no exchange rate.`}</p></div>
          <Link to="?tab=accounts" className={ui.soft}>Cash accounts</Link>
        </div>
        {d.cash.length ? <ul className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">{d.cash.map(c => {
          const short = c.waiting > c.have;
          return <li key={c.currency} className={`p-4 rounded-xl border ${short ? 'border-red-500/40 bg-red-500/5' : 'border-glass-border bg-bg-secondary/50'}`}>
            <p className="text-xl font-black tabular-nums break-words">{cash(c.have, c.currency)}</p>
            <p className="text-xs text-text-secondary">{many(c.accounts, 'account', 'accounts')}{c.usd != null && c.currency !== 'USD' && `, about ${dollars(c.usd)}`}</p>
            <p className={`mt-3 flex items-start gap-1.5 text-sm ${short ? `font-bold ${ui.bad}` : 'text-text-secondary'}`}>{short ? <AlertTriangle size={16} className="mt-0.5 shrink-0" /> : <CheckCircle2 size={16} className={`mt-0.5 shrink-0 ${ui.good}`} />}{!c.requests ? 'No withdrawals wait' : short ? `${cash(c.waiting - c.have, c.currency)} missing` : `${cash(c.waiting, c.currency)} waits, and is covered`}</p>
          </li>;
        })}</ul> : <p className="text-sm text-text-secondary">No cash account yet. One is made by itself with the first payment, or you add one.</p>}
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <h2 className="text-lg font-bold">What moved</h2>
        <div className="flex gap-1 p-1 rounded-xl bg-bg-secondary border border-glass-border" role="group" aria-label="Period">{PERIODS.map(([n, l]) => <button key={n} aria-pressed={days === n} onClick={() => setDays(n)} className={`min-h-9 px-3 rounded-lg text-sm font-bold ${days === n ? 'bg-accent-primary text-white' : 'text-text-secondary hover:text-text-primary'}`}>{l}</button>)}</div>
      </div>
      <div className="grid lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 min-w-0"><TimeChart title="NRT in and out of the reserve" note="Without corrections by hand" to="?tab=movements&account=nrt" series={FLOW} data={d.series.map(s => ({ ...s, time: time(s.at) }))} kind="line" empty="Nothing moved in this period" /></div>
        <div className="space-y-5 min-w-0">
          <section className={`${ui.card} p-5`} aria-label="Why the reserve changed">
            <h2 className="font-bold mb-3">Why the reserve changed</h2>
            {d.sources.length ? d.sources.map(s => <Row key={s.source} label={SOURCES[s.source] ?? s.source} note={many(s.count, 'time', 'times')} value={(s.nrt > 0 ? '+' : '−') + nrt(Math.abs(s.nrt))} />) : <p className="text-sm text-text-secondary">Nothing in this period.</p>}
          </section>
          <section className={`${ui.card} p-5`} aria-label="Who can approve payouts">
            <h2 className="font-bold">Who can approve payouts</h2>
            <p className="text-sm text-text-secondary mt-1">{d.approvers.length === 1 ? 'One admin, for any amount.' : `${d.approvers.length} admins, each alone and for any amount.`}</p>
            <p className="text-sm mt-2 break-words">{d.approvers.slice(0, 8).join(', ')}{d.approvers.length > 8 && ` and ${d.approvers.length - 8} more`}</p>
            {owner && <Link to="/admin/roles" className="inline-block mt-2 text-sm font-bold underline">Admin Roles</Link>}
          </section>
        </div>
      </div>
    </div>
  );
}

function Accounts({ d, open }: { d: Treasury; open: (x: Dialog) => void }) {
  const on = d.accounts.filter(a => a.counted), off = d.accounts.filter(a => !a.counted);
  const Card = ({ a }: { a: CashAccount }) => {
    const low = a.counted && !!a.lowAt && a.balance < a.lowAt;
    return <li className={`${ui.card} p-5 flex flex-col ${low ? '!border-amber-500/50' : ''}`}>
      <p className="font-bold break-words">{a.name}</p>
      <p className="text-2xl font-black mt-1 tabular-nums break-words">{cash(a.balance, a.currency)}</p>
      <p className={`text-xs mt-1 ${low ? `font-bold ${ui.warn}` : 'text-text-secondary'}`}>{low ? `Below your limit of ${cash(a.lowAt!, a.currency)}` : a.lowAt ? `Warns below ${cash(a.lowAt, a.currency)}` : 'No warning set'}</p>
      <p className="text-xs text-text-secondary">{a.last ? <>Last changed {when(a.last)}. <Link className="underline" to={`?tab=movements&account=${a.id}`}>See movements</Link></> : 'No movement written down yet'}</p>
      <div className="flex gap-2 pt-4 mt-auto"><button className={`${ui.soft} flex-1`} onClick={() => open({ kind: 'change', account: a })}><Pencil size={16} />Write a change</button><button className={`${ui.soft} !px-3`} aria-label={`Settings for ${a.name}, ${a.currency}`} title="Settings" onClick={() => open({ kind: 'limit', account: a })}><Settings2 size={16} /></button></div>
    </li>;
  };
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-text-secondary max-w-2xl">The app adds every purchase to the account that took it. It does not know about money you pay out or move yourself, so write that down here.</p><button className={ui.strong} onClick={() => open({ kind: 'add' })}><Plus size={16} />Add account</button></div>
      {on.length ? <ul className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">{on.map(a => <Card key={a.id} a={a} />)}</ul> : <div className={`${ui.card} p-10 text-center text-sm text-text-secondary`}>No cash account is counted yet.</div>}
      {off.length > 0 && <><h2 className="font-bold pt-2">Not counted in the totals</h2><ul className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4 opacity-80">{off.map(a => <Card key={a.id} a={a} />)}</ul></>}
    </div>
  );
}
