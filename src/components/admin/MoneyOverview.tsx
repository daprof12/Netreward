import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownLeft, ArrowRight, ArrowUpRight, ShoppingCart, Table2, TrendingDown, TrendingUp } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import NrtAmount from '@/components/ui/NrtAmount';
import { Skeleton } from '@/components/ui/skeleton';
import type { AdminMoney, MoneyKind } from '@/lib/adminApi';

const usd = (v: number) => (v !== 0 && Math.abs(v) < 0.01 ? 'under $0.01' : v.toLocaleString('en-US', { style: 'currency', currency: 'USD' }));
const short = (v: number) => v.toLocaleString('en-US', { notation: v >= 10000 ? 'compact' : 'standard', maximumFractionDigits: v < 10 ? 2 : 1 });
/** Totals are read at a glance: two decimals, none from 1,000 up. Tiny amounts stay exact. */
const round = (v: number) => (Math.abs(v) >= 1000 ? Math.round(v) : Math.abs(v) >= 0.01 ? Math.round(v * 100) / 100 : v);
const Total = ({ value, className, unitClassName }: { value: number; className?: string; unitClassName?: string }) => <NrtAmount value={round(Number(value))} className={className} unitClassName={unitClassName} />;
const card = 'bg-bg-card border border-glass-border rounded-xl p-5 min-w-0';

function Heading({ title, note, to, link = 'See all', children }: { title: string; note?: string; to?: string; link?: string; children?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3 mb-4">
      <div><h3 className="font-bold">{title}</h3>{note && <p className="text-xs text-text-secondary mt-0.5">{note}</p>}</div>
      <div className="flex items-center gap-1 shrink-0">
        {children}
        {to && <Link to={to} className="inline-flex items-center gap-1 text-xs font-bold text-accent-primary hover:underline py-1.5">{link} <ArrowRight size={12} /></Link>}
      </div>
    </div>
  );
}

function Change({ now, before, period }: { now: number; before: number; period: string }) {
  if (!now && !before) return <span>None in this period</span>;
  if (!before) return <span>None in the {period} before</span>;
  const pct = Math.round(((now - before) / before) * 100);
  if (!pct) return <span>Same as the {period} before</span>;
  const Icon = pct > 0 ? TrendingUp : TrendingDown;
  return <span className="inline-flex items-center gap-1"><Icon size={12} />{pct > 0 ? 'Up' : 'Down'} {Math.abs(pct).toLocaleString()}% on the {period} before</span>;
}

export interface Series { key: string; name: string; color: string }
const PAYMENTS: Series[] = [{ key: 'bought', name: 'Bought', color: '#059669' }, { key: 'checkout', name: 'Paid at checkout', color: '#3b82f6' }, { key: 'withdrawn', name: 'Withdrawn', color: '#eb6834' }];
const EARNINGS: Series[] = [{ key: 'users', name: 'People', color: '#059669' }, { key: 'partners', name: 'Partner cashback', color: '#3b82f6' }, { key: 'bonuses', name: 'Bonuses', color: '#eb6834' }];

export function TimeChart({ title, note, to, series, data, kind, empty }: { title: string; note: string; to: string; series: Series[]; data: Record<string, string | number>[]; kind: 'line' | 'stack'; empty: string }) {
  const [table, setTable] = useState(false);
  const none = data.every(d => series.every(s => !d[s.key]));
  const axes = [
    <CartesianGrid key="g" vertical={false} stroke="var(--glass-border)" />,
    <XAxis key="x" dataKey="time" axisLine={false} tickLine={false} interval="equidistantPreserveStart" minTickGap={16} tick={{ fontSize: 12, fill: 'var(--text-secondary)' }} />,
    <YAxis key="y" width={44} axisLine={false} tickLine={false} tickFormatter={short} tick={{ fontSize: 12, fill: 'var(--text-secondary)' }} />,
    <Tooltip key="t" cursor={kind === 'line' ? { stroke: 'var(--text-secondary)', strokeWidth: 1 } : { fill: 'var(--glass-border)' }} formatter={(v) => `${short(Number(v))} NRT`}
      itemStyle={{ color: 'var(--text-primary)' }} contentStyle={{ borderRadius: 12, border: '1px solid var(--glass-border)', background: 'var(--bg-card)', color: 'var(--text-primary)', fontSize: 12 }} />,
  ];
  return (
    <section className={card} aria-label={title}>
      <Heading title={title} note={note} to={to}>
        {!none && <button onClick={() => setTable(!table)} aria-pressed={table} title={table ? 'Show the chart' : 'Show as a table'} aria-label={table ? 'Show the chart' : 'Show as a table'}
          className={`touch p-2 rounded-lg hover:bg-bg-secondary ${table ? 'text-accent-primary' : 'text-text-secondary'}`}><Table2 size={15} /></button>}
      </Heading>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 mb-3 text-xs text-text-secondary">
        {series.map(s => <li key={s.key} className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm" style={{ background: s.color }} />{s.name}</li>)}
      </ul>
      <div className="h-56">
        {none ? <div className="h-full flex items-center justify-center text-sm text-text-secondary">{empty}</div>
          : table ? (
            <div className="h-full overflow-auto" tabIndex={0}>
              <table className="w-full text-xs tabular-nums">
                <thead className="sticky top-0 bg-bg-card"><tr><th className="text-left py-1.5">When</th>{series.map(s => <th key={s.key} className="text-right py-1.5 pl-3">{s.name}</th>)}</tr></thead>
                <tbody>{data.map((d, i) => <tr key={i} className="border-t border-glass-border"><td className="py-1.5 whitespace-nowrap">{d.time}</td>{series.map(s => <td key={s.key} className="text-right pl-3">{short(Number(d[s.key]))}</td>)}</tr>)}</tbody>
              </table>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              {kind === 'line' ? (
                <LineChart data={data} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>{axes}
                  {series.map(s => <Line key={s.key} type="linear" dataKey={s.key} name={s.name} stroke={s.color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" dot={false} activeDot={{ r: 5, stroke: 'var(--bg-card)', strokeWidth: 2 }} />)}
                </LineChart>
              ) : (
                <BarChart data={data} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>{axes}
                  {series.map((s, i) => <Bar key={s.key} stackId="a" dataKey={s.key} name={s.name} fill={s.color} maxBarSize={24} stroke="var(--bg-card)" strokeWidth={1} radius={i === series.length - 1 ? [4, 4, 0, 0] : 0} />)}
                </BarChart>
              )}
            </ResponsiveContainer>
          )}
      </div>
    </section>
  );
}

const KIND = {
  bought: { label: 'NRT bought', icon: ArrowDownLeft, to: '/admin/transactions' },
  checkout: { label: 'Checkout payment', icon: ShoppingCart, to: '/admin/checkout' },
  withdrawn: { label: 'Withdrawal', icon: ArrowUpRight, to: '/admin/withdrawals' },
};
const FAILED = 'text-red-700 dark:text-red-400 bg-red-500/10';
const STATUS: Record<string, string> = {
  completed: 'text-emerald-700 dark:text-emerald-400 bg-emerald-500/10', pending: 'text-amber-700 dark:text-amber-400 bg-amber-500/10', processing: 'text-blue-700 dark:text-blue-400 bg-blue-500/10',
};

function Top({ title, note, to, rows, people }: { title: string; note: string; to: string; rows: { title: string; nrt: number; people: number }[]; people: [string, string] }) {
  const max = Math.max(...rows.map(r => Number(r.nrt)), 0);
  return (
    <section className={card} aria-label={title}>
      <Heading title={title} note={note} to={to} />
      {rows.length ? (
        <ol className="space-y-3">
          {rows.map((r, i) => (
            <li key={i}>
              <div className="flex justify-between gap-3 text-sm"><span className="truncate" title={r.title}>{r.title}</span><Total value={r.nrt} className="font-bold whitespace-nowrap" /></div>
              <div className="flex items-center gap-3 mt-1">
                <div className="flex-1 h-1.5 rounded-full bg-bg-secondary"><div className="h-full rounded-full bg-accent-primary" style={{ width: `${(Number(r.nrt) / max) * 100}%` }} /></div>
                <span className="text-xs text-text-secondary whitespace-nowrap">{r.people.toLocaleString()} {people[r.people === 1 ? 0 : 1]}</span>
              </div>
            </li>
          ))}
        </ol>
      ) : <p className="text-sm text-text-secondary py-8 text-center">None in this period</p>}
    </section>
  );
}

function Fact({ label, value, note, to }: { label: string; value: ReactNode; note?: ReactNode; to: string }) {
  return (
    <Link to={to} className="flex items-start justify-between gap-4 py-3 border-t border-glass-border first:border-0 first:pt-0 group">
      <span className="text-sm text-text-secondary group-hover:text-text-primary">{label}{note && <span className="block text-xs">{note}</span>}</span>
      <span className="font-bold text-right whitespace-nowrap tabular-nums">{value}</span>
    </Link>
  );
}

/** Payments, earnings and where the money is. `period` is a word such as "7 days", used to name the comparison. */
export default function MoneyOverview({ money, period, timeLabel, country }: { money: AdminMoney | null; period: string; timeLabel: (at: string) => string; country: string }) {
  if (!money) return (
    <div className="space-y-4" role="status" aria-label="Loading payments and earnings">
      <Skeleton className="h-60 xl:h-32 rounded-xl" />
      <div className="grid lg:grid-cols-2 gap-4"><Skeleton className="h-80 rounded-xl" /><Skeleton className="h-80 rounded-xl" /></div>
    </div>
  );
  const { totals: t, now } = money;
  const data = money.series.map(s => ({ ...s, time: timeLabel(s.at) }));
  const tiles: { kind: MoneyKind; label: string; to: string; add?: MoneyKind }[] = [
    { kind: 'bought', label: 'NRT bought', to: '/admin/transactions' },
    { kind: 'checkout', label: 'Paid at checkout', to: '/admin/checkout' },
    { kind: 'withdrawn', label: 'Withdrawn', to: '/admin/withdrawals' },
    { kind: 'users', add: 'bonuses', label: 'Earned, with bonuses', to: '/admin/earnings' },
    { kind: 'partners', label: 'Partner cashback', to: '/admin/earnings' },
    { kind: 'fees', label: 'NetReward fees', to: '/admin/config/rewards' },
  ];
  const used = now.budget ? (now.spent / now.budget) * 100 : 0;
  return (
    <div className="space-y-4">
      <section aria-label="Payments and earnings">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 mb-3">
          <h2 className="text-lg font-bold">Payments and earnings</h2>
          <Link to="/admin/config/token" className="text-sm text-text-secondary hover:text-text-primary">1 NRT = <b className="text-text-primary">${money.rate.toLocaleString('en-US', { maximumFractionDigits: 7 })}</b></Link>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 2xl:grid-cols-6 gap-px bg-glass-border border border-glass-border rounded-xl overflow-hidden">
          {tiles.map(({ kind, add, label, to }) => {
            const nrt = Number(t[kind].nrt) + Number(add ? t[add].nrt : 0), dollars = Number(t[kind].usd) + Number(add ? t[add].usd : 0), before = Number(t[kind].before) + Number(add ? t[add].before : 0);
            const fee = kind === 'fees';
            return (
              <Link key={kind} to={to} className="bg-bg-card p-4 hover:bg-bg-secondary transition-colors min-w-0">
                <p className="text-sm text-text-secondary">{label}</p>
                <p className="text-xl sm:text-2xl font-bold mt-1 truncate">{fee ? usd(dollars) : <Total value={nrt} />}</p>
                <p className="text-xs text-text-secondary mt-1">{fee ? `${t.fees.count.toLocaleString()} ${t.fees.count === 1 ? 'fee' : 'fees'}` : usd(dollars)}</p>
                {money.compared && <p className="text-xs text-text-secondary mt-1"><Change now={fee ? dollars : nrt} before={before} period={period} /></p>}
              </Link>
            );
          })}
        </div>
        {money.noRate.length > 0 && <p className="text-xs text-amber-700 dark:text-amber-400 mt-2">Payments in {money.noRate.join(', ')} are not in the dollar amounts, because no exchange rate is set for {money.noRate.length === 1 ? 'it' : 'them'}.</p>}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <TimeChart title="Payments" note="NRT bought, spent and cashed out" to="/admin/transactions" series={PAYMENTS} data={data} kind="line" empty="No payments in this period" />
        <TimeChart title="Earnings" note="NRT earned from campaigns and bonuses" to="/admin/earnings" series={EARNINGS} data={data} kind="stack" empty="No earnings in this period" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <section className={`${card} lg:col-span-2`} aria-label="Latest payments">
          <Heading title="Latest payments" to="/admin/transactions" />
          {money.latest.length ? (
            <ul className="divide-y divide-glass-border -my-2.5">
              {money.latest.map(p => {
                const k = KIND[p.kind];
                return (
                  <li key={p.kind + p.id}>
                    <Link to={k.to} className="flex items-center gap-3 py-2.5 group">
                      <span className="w-9 h-9 rounded-lg bg-bg-secondary flex items-center justify-center shrink-0 text-text-secondary"><k.icon size={16} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold truncate group-hover:underline">{p.who || 'Unknown'}</span>
                        <span className="block text-xs text-text-secondary">{k.label} {p.what}{p.fiat != null && `, ${Number(p.fiat).toLocaleString()} ${p.cur}`}</span>
                      </span>
                      <span className="text-right shrink-0">
                        <span className="block text-sm font-bold"><NrtAmount value={p.nrt} /></span>
                        <span className="block text-xs text-text-secondary">{new Date(p.at).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                        {p.status !== 'completed' && <span className={`sm:hidden inline-block mt-1 px-2 py-0.5 text-xs font-semibold capitalize rounded-md ${STATUS[p.status] || FAILED}`}>{p.status}</span>}
                      </span>
                      <span className={`hidden sm:block w-24 text-center text-xs font-semibold capitalize rounded-md py-1 ${STATUS[p.status] || FAILED}`}>{p.status}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : <p className="text-sm text-text-secondary py-8 text-center">No payments yet</p>}
        </section>

        <section className={card} aria-label="Where the NRT is now">
          <Heading title="Where the NRT is now" note={country === 'Global' ? undefined : 'All countries'} />
          <Fact label="Treasury" value={<Total value={now.treasury} />} to="/admin/config/treasury" />
          <Fact label="In people's wallets" note={<>plus <Total value={now.unclaimed} unitClassName="ml-1" /> not collected yet</>} value={<Total value={now.wallets} />} to="/admin/wallets" />
          <Fact label="Withdrawals waiting" note={now.waitingSince ? `${now.waiting} open, oldest from ${new Date(now.waitingSince).toLocaleDateString([], { day: 'numeric', month: 'short' })}` : 'None open'} value={<Total value={now.waitingNrt} />} to="/admin/withdrawals" />
          <Fact label="Subscriptions" note={`${now.subscriptions} active${now.late ? `, ${now.late} with a late payment` : ''}`} value={<><Total value={now.monthlyNrt} /><span className="text-xs font-normal text-text-secondary"> a month</span></>} to="/admin/checkout" />
          <Fact label="Campaign budgets" note={`${now.running} running`} value={<Total value={now.budget} />} to="/admin/campaigns" />
          <div className="h-1.5 rounded-full bg-bg-secondary" role="img" aria-label={`${used.toFixed(0)}% of the running budgets is spent`}><div className="h-full rounded-full bg-accent-primary" style={{ width: `${Math.min(100, used)}%` }} /></div>
          <p className="text-xs text-text-secondary mt-1.5"><Total value={now.spent} unitClassName="ml-1" /> spent ({used.toFixed(used < 10 ? 1 : 0)}%)</p>
        </section>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Top title="Campaigns that paid most" note="Rewards and cashback together" to="/admin/campaigns" rows={money.topCampaigns} people={['person', 'people']} />
        <Top title="Merchants paid most" note="Checkout payments and subscriptions" to="/admin/checkout" rows={money.topMerchants} people={['buyer', 'buyers']} />
      </div>
    </div>
  );
}
