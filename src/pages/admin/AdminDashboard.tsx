import { useState, useEffect, useCallback, useRef, lazy, Suspense } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Users, Target, Smartphone, Calendar, Globe, CheckCircle2, Loader2, RefreshCw } from 'lucide-react';
import { Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { adminDashboardApi, type AdminMoney } from '@/lib/adminApi';
import SecurityCard from '@/components/admin/SecurityCard';
import MoneyOverview from '@/components/admin/MoneyOverview';
import { useAdminTodo } from '@/hooks/useAdminTodo';
import { useCan } from '@/stores/useAdminAccess';
import { countryName } from '@/lib/countryName';
import { Skeleton } from '@/components/ui/skeleton';

const UsersMap = lazy(() => import('@/components/admin/UsersMap'));
import { useToastStore } from '@/stores/useToastStore';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useLive } from '@/lib/liveSync';

const USER_ROLE_COLORS: Record<string, string> = { 
  user: '#6366f1', 
  sp: '#10B981', 
  isp: '#3B82F6', 
  store: '#EC4899', 
  influencer: '#8B5CF6', 
  admin: '#F59E0B' 
};

const ROLE_LABELS: Record<string, string> = { 
  user: 'Standard', 
  sp: 'SP', 
  isp: 'ISP', 
  store: 'Store', 
  influencer: 'Influencer', 
  admin: 'Admin' 
};

function KpiCard({ label, value, sub, icon: Icon, color, loading }: { label: string; value: string; sub: string; icon: typeof Users; color: string; loading?: boolean }) {
  return (
    <div className="glass p-4 rounded-2xl border border-glass-border">
      <div className="flex justify-between items-start mb-2">
        <div className="w-9 h-9 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: `${color}20` }}>
          <Icon size={18} style={{ color }} />
        </div>
        <span className="text-xs font-medium text-text-secondary whitespace-nowrap ml-2">{sub}</span>
      </div>
      <p className="text-xs text-text-secondary font-medium">{label}</p>
      {loading ? (
        <div className="h-7 flex items-center"><Loader2 size={16} className="animate-spin text-text-secondary" /></div>
      ) : (
        <h3 className="text-xl font-bold text-text-primary mt-0.5">{value}</h3>
      )}
    </div>
  );
}

const DAYS: Record<string, number> = { 'Last 24H': 1, 'Last 7D': 7, 'Last 30D': 30, 'Last 3M': 90 };

const VERBS: Record<string, string> = { insert: 'Added', create: 'Added', update: 'Changed', delete: 'Deleted' };
const THINGS: Record<string, string> = {
  waitlist_pre_purchases: 'waitlist payment', admin_treasury: 'treasury balance', kv_settings: 'setting', kyc_submissions: 'KYC request', p2p_disputes: 'P2P dispute',
  withdrawal_requests: 'withdrawal', users: 'user', campaigns: 'campaign', services: 'service', networks: 'network', leaderboard_events: 'leaderboard event',
};

/** "Changed withdrawal: pending to completed" in place of a table name and an id. */
function describe(log: any) {
  const after = log.payload_after || {}, before = log.payload_before || {}, row = { ...before, ...after };
  const verb = VERBS[String(log.action).toLowerCase()] || String(log.action || 'Changed').replace(/_/g, ' ');
  const thing = THINGS[log.resource_type] || String(log.resource_type || '').replace(/_/g, ' ');
  const name = row.title || row.name || row.display_name || row.email || row.subject || row.key;
  const moved = before.status && after.status && before.status !== after.status ? `${before.status} to ${after.status}` : '';
  return { text: `${verb} ${thing}`, detail: [name, moved.replace(/_/g, ' ')].filter(x => typeof x === 'string' && x).join(', ') };
}

/** What needs an admin today. */
function Waiting() {
  const { items: all, loaded } = useAdminTodo(), items = all.filter(i => i.to !== '/admin/system'); // the security card shows those
  if (!loaded) return <div className="h-11" />;
  const open = items.filter(i => i.count);
  const unread = items.filter(i => i.count === null);
  return (
    <section aria-label="Waiting for you" className="flex flex-wrap items-center gap-2 min-h-11">
      {open.length > 0 && <h2 className="text-sm font-bold mr-1">Waiting for you</h2>}
      {open.map(i => (
        <Link key={i.to} to={i.to} className="inline-flex items-center gap-2 min-h-11 px-3.5 rounded-xl border border-amber-500/40 bg-amber-500/10 text-sm hover:bg-amber-500/20 transition-colors">
          <b className="tabular-nums">{i.count!.toLocaleString()}</b>{i.label}
        </Link>
      ))}
      {!open.length && !unread.length && <p className="inline-flex items-center gap-2 text-sm text-text-secondary"><CheckCircle2 size={16} className="text-accent-primary" />Nothing is waiting for you</p>}
      {unread.length > 0 && <p className="text-xs text-text-secondary">Could not count: {unread.map(i => i.label.toLowerCase()).join(', ')}</p>}
    </section>
  );
}

export default function AdminDashboard() {
  usePageTitle('Admin Dashboard');
  const canSeeLog = useCan('system');
  const [loading, setLoading] = useState(true);
  const { showToast } = useToastStore();
  const [money, setMoney] = useState<AdminMoney | null>(null);
  const [moneyError, setMoneyError] = useState('');
  const request = useRef(0);
  const [kpis, setKpis] = useState({ totalUsers: 0, activeCampaigns: 0, activeDevices: 0 });
  const [userRoleData, setUserRoleData] = useState<{ name: string; value: number }[]>([]);
  const [recentActivity, setRecentActivity] = useState<any[]>([]);
  const [country, setCountry] = useState('Global');
  const [dateRange, setDateRange] = useState('Last 7D');

  const fetchData = useCallback(async () => {
    const mine = ++request.current; // an older, slower answer must not replace a newer one
    const days = DAYS[dateRange] ?? null, where = country === 'Global' ? null : country;
    setLoading(true);
    const [overview, cash, activity] = await Promise.allSettled([
      adminDashboardApi.fetchOverview(days, where), adminDashboardApi.fetchMoney(days, where), adminDashboardApi.fetchRecentActivity(8),
    ]);
    if (mine !== request.current) return;
    if (overview.status === 'fulfilled') {
      const o = overview.value;
      setKpis(o);
      setUserRoleData(o.roles.map(r => ({ name: ROLE_LABELS[r.name] || r.name, value: r.value })));
    }
    if (activity.status === 'fulfilled') setRecentActivity(activity.value);
    if (cash.status === 'fulfilled') { setMoney(cash.value); setMoneyError(''); }
    else setMoneyError(cash.reason?.code === 'PGRST202' ? 'Payments and earnings need database script 30, which has not been run yet.' : 'Payments and earnings could not be loaded.');
    if (overview.status === 'rejected') showToast(overview.reason?.message || 'Could not load the dashboard', 'danger');
    setLoading(false);
  }, [country, dateRange, showToast]);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Many things change in a busy hour, so the figures are read again at most every 20 seconds.
  const nextRead = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useLive(['users', 'campaigns', 'devices', 'transactions', 'p2p_disputes', 'withdrawal_requests'], () => { nextRead.current ??= setTimeout(() => { nextRead.current = undefined; void fetchData(); }, 20_000); });
  useEffect(() => () => clearTimeout(nextRead.current), []);

  const roleColors = userRoleData.map(r => {
    const key = Object.entries(ROLE_LABELS).find(([, v]) => v === r.name)?.[0] || 'user';
    return USER_ROLE_COLORS[key] || '#6366f1';
  });

  const timeLabel = (at: string) => new Date(at).toLocaleString([], money?.unit === 'hour' ? { hour: '2-digit', minute: '2-digit' } : money?.unit === 'month' ? { month: 'short', year: '2-digit', timeZone: 'UTC' } : { month: 'short', day: 'numeric', timeZone: 'UTC' });

  return (
    <motion.div className="space-y-6" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black tracking-tight">Admin Dashboard</h1>
          <p className="text-sm text-text-secondary">Payments, earnings, users and what needs you today</p>
        </div>
        <div className="flex items-center gap-2 w-full sm:w-auto min-w-0">
          <button onClick={fetchData} className="p-2.5 shrink-0 bg-bg-secondary border border-glass-border rounded-lg hover:bg-glass-bg transition-colors" title="Refresh" aria-label="Refresh">
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>
          <div className="flex-1 min-w-0 sm:flex-none sm:w-48">
            <div className="flex items-center gap-1.5 bg-bg-secondary border border-glass-border rounded-lg px-3">
              <Globe size={14} className="text-text-secondary shrink-0" />
              <select aria-label="Country" value={country} onChange={e => setCountry(e.target.value)} className="flex-1 min-w-0 min-h-11 bg-transparent text-sm text-text-primary outline-none cursor-pointer">
                <option value="Global">All countries</option>
                {(money?.countries || []).flatMap(c => c.code ? [<option key={c.code} value={c.code}>{countryName(c.code)}</option>] : [])}
              </select>
            </div>
          </div>
          <div className="flex items-center gap-1.5 bg-bg-secondary border border-glass-border rounded-lg px-3">
            <Calendar size={14} className="text-text-secondary" />
            <select aria-label="Period" value={dateRange} onChange={e => setDateRange(e.target.value)} className="min-h-11 bg-transparent text-sm text-text-primary outline-none cursor-pointer">
              {['Last 24H', 'Last 7D', 'Last 30D', 'Last 3M', 'All Time'].map(d => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
        </div>
      </div>

      <SecurityCard />
      <Waiting />

      {moneyError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl border border-red-500/40 bg-red-500/10 text-sm">
          <span>{moneyError}</span><button onClick={fetchData} className="font-bold underline py-2">Try again</button>
        </div>
      )}
      {(money || !moneyError) && (
        <div className={loading && money ? 'opacity-60 transition-opacity' : 'transition-opacity'} aria-busy={loading}>
          <MoneyOverview money={money} period={{ 'Last 24H': '24 hours', 'Last 7D': '7 days', 'Last 30D': '30 days', 'Last 3M': '3 months' }[dateRange] || ''} timeLabel={timeLabel} country={country} />
        </div>
      )}

      <h2 className="text-lg font-bold pt-2">Users and activity</h2>
      <div className="stat-grid md:grid-cols-3">
        <KpiCard label="Total Users" value={kpis.totalUsers.toLocaleString()} sub="across all roles" icon={Users} color="#6366f1" loading={loading} />
        <KpiCard label="Active Campaigns" value={kpis.activeCampaigns.toString()} sub="running now" icon={Target} color="#10B981" loading={loading} />
        <KpiCard label="Active Devices" value={kpis.activeDevices.toString()} sub="seen in 15 min" icon={Smartphone} color="#3B82F6" loading={loading} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <section className="bg-bg-card border border-glass-border rounded-xl p-5 lg:col-span-2 min-w-0" aria-label="Users by country">
          <h3 className="font-bold mb-4">Users by Country</h3>
          {money ? <Suspense fallback={<Skeleton className="aspect-[2/1] rounded-xl" />}><UsersMap countries={money.countries} selected={country} onSelect={setCountry} /></Suspense>
            : moneyError ? <p className="py-16 text-center text-sm text-text-secondary">The map could not be loaded</p> : <Skeleton className="aspect-[2/1] rounded-xl" />}
        </section>

        {/* User Roles Pie */}
        <div className="bg-bg-card border border-glass-border rounded-xl p-5">
          <h3 className="font-bold mb-4">Users by Role</h3>
          {userRoleData.length > 0 ? (
            <>
              <div className="h-40 flex items-center justify-center">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={userRoleData} cx="50%" cy="50%" innerRadius={40} outerRadius={68} paddingAngle={3} dataKey="value">
                      {userRoleData.map((_, i) => <Cell key={i} fill={roleColors[i]} />)}
                    </Pie>
                    <Tooltip contentStyle={{ borderRadius: '12px', border: '1px solid var(--glass-border)', background: 'var(--bg-card)', fontSize: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-1.5 mt-2">
                {userRoleData.map((d, i) => (
                  <div key={d.name} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2"><div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: roleColors[i] }} /><span className="text-text-secondary">{d.name}</span></div>
                    <span className="font-bold">{d.value.toLocaleString()}</span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="h-40 flex items-center justify-center text-text-secondary text-sm">{loading ? <Loader2 className="animate-spin" size={24} /> : 'No users yet'}</div>
          )}
        </div>

        {/* Recent Audit Log */}
        {canSeeLog && <div className="bg-bg-card border border-glass-border rounded-xl p-5 lg:col-span-3">
          <div className="flex justify-between items-center mb-4">
            <h3 className="font-bold">Recent Activity</h3>
            <Link to="/admin/system?tab=log" className="text-xs font-bold text-accent-primary hover:underline py-3.5">See all</Link>
          </div>
          <div className="divide-y divide-glass-border">
            {recentActivity.length > 0 ? recentActivity.map((log: any) => {
              const { text, detail } = describe(log);
              return (
                <div key={log.id} className="flex gap-3 py-2">
                  <span className={`w-2 h-2 mt-1.5 rounded-full shrink-0 ${log.severity === 'critical' ? 'bg-red-500' : log.severity === 'warning' ? 'bg-amber-500' : 'bg-green-500'}`} />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-text-primary">{text}{['critical', 'warning'].includes(log.severity) && <span className="sr-only"> ({log.severity})</span>}</p>
                    <p className="text-xs text-text-secondary break-words">{detail && `${detail}, `}{log.created_at && new Date(log.created_at).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p>
                  </div>
                </div>
              );
            }) : (
              <div className="text-center py-8 text-text-secondary text-sm">{loading ? 'Loading...' : 'No recent activity'}</div>
            )}
          </div>
        </div>}
      </div>
    </motion.div>
  );
}
