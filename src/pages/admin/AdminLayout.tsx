import { Fragment, useState, useEffect } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import CountryFilter from '@/components/admin/CountryFilter';
import { isGlobalPage, useAdminCountry } from '@/stores/useAdminCountry';
import { countryName } from '@/lib/countryName';
import AdminTodoBell from '@/components/admin/AdminTodoBell';
import {
  LayoutDashboard, Users, ShieldCheck, FileCheck, FileText,
  ArrowLeftRight, ShoppingCart, TrendingUp, Wallet, Star, CreditCard,
  Target, Layers, Network, Smartphone, Gift, Megaphone,
  Settings, Coins, Code,
  MessageSquare, Headphones, BookOpen, UserSquare,
  Activity, Lock, Wrench, AlertTriangle, Rocket, Trophy, Clock,
  LogOut, Menu, X, ChevronDown, Shield, Moon, Sun, UserRound
} from 'lucide-react';
import { useAuthStore } from '@/stores/useAuthStore';
import { useThemeStore } from '@/stores/useThemeStore';
import LogoutConfirmModal from '@/components/ui/LogoutConfirmModal';
import { supabase } from '@/lib/supabase';
import Avatar from '@/components/ui/Avatar';
import { useProfile } from '@/hooks/useProfile';
import NrtLogo from '@/components/ui/NrtLogo';
import PageSkeleton from '@/components/PageSkeleton';
import { AdminWelcome, NoAccess } from '@/components/admin/AdminWelcome';
import { canOpenPage } from '@/lib/adminAreas';
import { useAdminAccess } from '@/stores/useAdminAccess';
import { SecondStepGate } from '@/components/admin/SecondStep';
import { Button } from '@/components/ui/Button';

interface NavItem { label: string; to: string; icon: typeof LayoutDashboard; }
interface NavGroup { group: string; items: NavItem[]; }

const NAV: NavGroup[] = [
  { group: 'Overview', items: [
    { label: 'Dashboard', to: '/admin', icon: LayoutDashboard },
  ]},
  { group: 'Users & Accounts', items: [
    { label: 'User Management', to: '/admin/users', icon: Users },
    { label: 'Admin Roles', to: '/admin/roles', icon: ShieldCheck },
    { label: 'KYC Review', to: '/admin/kyc', icon: FileCheck },
  ]},
  { group: 'Financial', items: [
    { label: 'Transactions', to: '/admin/transactions', icon: ArrowLeftRight },
    { label: 'Fiat Management', to: '/admin/withdrawals', icon: Wallet },
    { label: 'Checkout', to: '/admin/checkout', icon: ShoppingCart },
    { label: 'Earnings & Cashback', to: '/admin/earnings', icon: TrendingUp },
    { label: 'Wallets', to: '/admin/wallets', icon: Wallet },
    { label: 'Exchangers', to: '/admin/exchangers', icon: Star },
    { label: 'Payment Gateway', to: '/admin/payments', icon: CreditCard },
  ]},
  { group: 'Platform', items: [
    { label: 'Campaigns', to: '/admin/campaigns', icon: Target },
    { label: 'Waitlist', to: '/admin/waitlist', icon: Clock },
    { label: 'Earning Tasks', to: '/admin/earning-tasks', icon: Megaphone },
    { label: 'Blog', to: '/admin/blog', icon: FileText },
    { label: 'Services', to: '/admin/services', icon: Layers },
    { label: 'Networks', to: '/admin/networks', icon: Network },
    { label: 'Devices', to: '/admin/devices', icon: Smartphone },
    { label: 'Tracking', to: '/admin/tracking', icon: Activity },
    { label: 'Referrals', to: '/admin/referrals', icon: Gift },
    { label: 'Leaderboard Management', to: '/admin/leaderboard', icon: Trophy },
  ]},
  { group: 'Configuration', items: [
    { label: 'Rewards & Fees', to: '/admin/config/rewards', icon: Settings },
    { label: 'Token Config', to: '/admin/config/token', icon: Coins },
    { label: 'Token Launch', to: '/admin/config/launch', icon: Rocket },
    { label: 'API & Endpoints', to: '/admin/config/api', icon: Code },
    { label: 'Treasury Management', to: '/admin/config/treasury', icon: Lock },
  ]},
  { group: 'P2P & Support', items: [
    { label: 'P2P Management', to: '/admin/p2p', icon: MessageSquare },
    { label: 'Support Tickets', to: '/admin/support', icon: Headphones },
    { label: 'Guide', to: '/admin/guides', icon: BookOpen },
    { label: 'CRM & Marketing', to: '/admin/crm', icon: UserSquare },
  ]},
  { group: 'System', items: [
    { label: 'Security & System', to: '/admin/system', icon: Shield },
  ]},
];

export default function AdminLayout() {
  const { user, signOut, setHasOnboarded } = useAuthStore();
  const { profile } = useProfile();
  const { theme, setTheme } = useThemeStore();
  const { areas, names, failed, load, step } = useAdminAccess();
  const { pathname, search } = useLocation();
  const { country, choose: chooseCountry } = useAdminCountry();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(() => window.innerWidth >= 1024);
  // A window that gets narrow, or a tablet that is turned, closes the menu: it would cover the page.
  const [phone, setPhone] = useState(() => window.innerWidth < 768);
  useEffect(() => {
    const m = window.matchMedia('(width < 48rem)'), turn = () => { setPhone(m.matches); if (m.matches) setSidebarOpen(false); };
    m.addEventListener('change', turn); return () => m.removeEventListener('change', turn);
  }, []);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [showAvatarMenu, setShowAvatarMenu] = useState(false);
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [tokenFrozen, setTokenFrozen] = useState(false);

  useEffect(() => {
    const read = async () => {
      try {
        const { data } = await supabase.from('kv_settings').select('key, value').in('key', ['maintenance_mode', 'token_frozen']);
        (data || []).forEach((s: any) => {
          if (s.key === 'maintenance_mode') setMaintenanceMode(s.value === 'true');
          if (s.key === 'token_frozen') setTokenFrozen(s.value === 'true');
        });
      } catch (e) { /* settings may not exist */ }
    };
    void read();
    window.addEventListener('nr-controls', read); // changed on the dashboard or the security page
    return () => window.removeEventListener('nr-controls', read);
  }, []);

  // A changed role shows up without signing in again.
  useEffect(() => {
    void load();
    const again = () => { if (!document.hidden) void load(); };
    const timer = setInterval(again, 60_000);
    document.addEventListener('visibilitychange', again);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', again); };
  }, [load, user?.id]);

  const nav = !areas?.length ? [] : NAV.map(g => ({ ...g, items: g.items.filter(i => canOpenPage(areas, i.to)) })).filter(g => g.items.length);
  const myName = profile?.display_name || user?.email || 'Admin';
  const roleName = names.join(', ') || (areas ? 'No role' : '');

  const page = () => {
    if (failed) return <NoAccess title="Your role did not load" message="Check your connection, then try again." action={<Button onClick={() => load()}>Try again</Button>} />;
    if (!areas) return <PageSkeleton />;
    if (!areas.length && !/^\/admin\/profile\/?$/.test(pathname)) return <NoAccess title="You have no admin role yet" message="Ask an Owner to give you one in Admin Roles. This page updates by itself." />;
    if (!canOpenPage(areas, pathname)) return <NoAccess title="Your role does not include this page" message="Ask an Owner if you need it for your work." action={<Link to="/admin" className="btn btn-primary">Go to your pages</Link>} />;
    if (/^\/admin\/?$/.test(pathname) && !areas.includes('all') && !areas.includes('overview')) return <AdminWelcome links={nav.flatMap(g => g.items).filter(i => i.to !== '/admin')} />;
    return <Outlet context={{ askLogout: () => setShowLogoutConfirm(true) }} />;
  };

  const handleLogout = async () => { await signOut(); useAdminAccess.getState().clear(); setHasOnboarded(false); navigate('/admin/login'); };

  if (areas && step !== 'done') return <SecondStepGate step={step} onSignOut={() => void handleLogout()} />;

  const toggleGroup = (group: string) =>
    setCollapsedGroups(prev => ({ ...prev, [group]: !prev[group] }));

  return (
    <div className="flex h-screen bg-bg-primary text-text-primary overflow-hidden max-w-none w-full">
      {/* Sidebar */}
      <motion.aside
        initial={false}
        animate={{ width: sidebarOpen ? 240 : phone ? 0 : 60 }}
        inert={phone && !sidebarOpen}
        transition={{ duration: 0.2 }}
        className="bg-bg-card border-r border-glass-border flex flex-col overflow-hidden shrink-0"
      >
        <div className="flex flex-col h-full">
          {/* Brand */}
          <div className="p-5 border-b border-glass-border flex items-center gap-3">
            <NrtLogo size={32} animate="draw" />
            {sidebarOpen && <span className="font-black text-lg tracking-tight text-gradient">NetReward</span>}
          </div>

          {/* Status banners */}
          {(maintenanceMode || tokenFrozen) && sidebarOpen && (
            <div className="mx-3 mt-3 space-y-1.5">
              {maintenanceMode && <div className="text-xs font-bold bg-amber-500/20 text-amber-400 px-3 py-1.5 rounded-lg flex items-center gap-2"><Wrench size={10} /> MAINTENANCE MODE ON</div>}
              {tokenFrozen && <div className="text-xs font-bold bg-red-500/20 text-red-400 px-3 py-1.5 rounded-lg flex items-center gap-2"><AlertTriangle size={10} /> TOKEN FROZEN</div>}
            </div>
          )}

          {/* Nav */}
          <nav onClick={(e) => { if (phone && (e.target as HTMLElement).closest('a')) setSidebarOpen(false); }} className="relative flex-1 overflow-y-auto py-3 space-y-0.5 px-2 scrollbar-hide">
            {nav.map(({ group, items }) => (
              <div key={group} className="mb-1">
                {sidebarOpen && (
                  <button
                    onClick={() => toggleGroup(group)}
                    className="w-full flex items-center justify-between px-3 py-1.5 pointer-coarse:min-h-11 text-xs font-black text-text-secondary uppercase tracking-wider hover:text-text-primary transition-colors"
                  >
                    {group}
                    <ChevronDown size={12} className={`transition-transform ${collapsedGroups[group] ? '-rotate-90' : ''}`} />
                  </button>
                )}
                <AnimatePresence initial={false}>
                  {!collapsedGroups[group] && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                      {items.map(({ label, to, icon: Icon }) => (
                        <NavLink
                          key={to}
                          to={to}
                          end={to === '/admin'}
                          className={({ isActive }) =>
                            `flex items-center gap-3 px-3 py-2 pointer-coarse:min-h-11 rounded-lg text-sm transition-all mb-0.5 ${
                              isActive
                                ? 'bg-accent-primary text-white font-bold shadow-sm shadow-accent-primary/30'
                                : 'text-text-secondary hover:bg-bg-secondary hover:text-text-primary'
                            }`
                          }
                        >
                          <Icon size={16} className="shrink-0" />
                          <span className={sidebarOpen ? 'truncate' : 'sr-only'}>{label}</span>
                        </NavLink>
                      ))}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ))}
          </nav>

          {/* The signed-in admin, and logging out below */}
          <div onClick={(e) => { if (phone && (e.target as HTMLElement).closest('a')) setSidebarOpen(false); }} className={`border-t border-glass-border space-y-1 ${sidebarOpen ? 'p-3' : 'p-2'}`}>
            <NavLink to="/admin/profile" title="My profile" className={`flex items-center gap-3 p-2 rounded-lg hover:bg-bg-secondary transition-colors ${sidebarOpen ? '' : 'justify-center'}`}>
              <Avatar src={profile?.avatar_url} name={myName} size={sidebarOpen ? 36 : 28} />
              <span className={sidebarOpen ? 'flex-1 min-w-0' : 'sr-only'}>
                <span className="block text-sm font-bold text-text-primary truncate">{myName}</span>
                <span className="block truncate text-xs text-text-secondary">{roleName}</span>
              </span>
            </NavLink>
            <button type="button" title="Log out" onClick={() => setShowLogoutConfirm(true)} className={`w-full min-h-10 flex items-center gap-3 px-3 rounded-lg text-sm font-bold text-red-700 dark:text-red-400 hover:bg-red-600/10 transition-colors ${sidebarOpen ? '' : 'justify-center'}`}>
              <LogOut size={16} className="shrink-0" /><span className={sidebarOpen ? '' : 'sr-only'}>Log out</span>
            </button>
          </div>
        </div>
      </motion.aside>

      {/* Main */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        {/* Topbar */}
        <header className="h-14 border-b border-glass-border flex items-center px-4 gap-4 bg-bg-card/80 backdrop-blur-sm shrink-0 relative z-[100]">
          <button aria-label={sidebarOpen ? 'Make the menu smaller' : 'Make the menu larger'}
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="p-1.5 rounded-lg hover:bg-bg-secondary text-text-secondary transition-colors"
          >
            {sidebarOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
          <div className="flex-1" />
          <CountryFilter />
          <AdminTodoBell />
          {/* Avatar dropdown */}
          <div className="relative">
            <button
              type="button"
              aria-label={`Your menu, ${myName}`}
              aria-expanded={showAvatarMenu}
              onClick={() => setShowAvatarMenu(!showAvatarMenu)}
              className="flex items-center gap-2 ml-2 p-1 rounded-xl hover:bg-bg-secondary transition-colors"
            >
              <Avatar src={profile?.avatar_url} name={myName} size={34} />
              <span className="hidden md:block max-w-40 truncate text-sm font-bold">{myName}</span>
              <ChevronDown size={14} className={`text-text-secondary transition-transform ${showAvatarMenu ? 'rotate-180' : ''}`} />
            </button>
            <AnimatePresence>
              {showAvatarMenu && (
                <>
                  <div className="fixed inset-0 z-[90]" onClick={() => setShowAvatarMenu(false)} />
                  <motion.div
                    initial={{ opacity: 0, y: -8, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -8, scale: 0.95 }}
                    transition={{ duration: 0.15 }}
                    className="absolute right-0 top-12 z-[100] w-64 bg-bg-card border border-glass-border rounded-2xl shadow-2xl overflow-hidden"
                  >
                    <Link to="/admin/profile" onClick={() => setShowAvatarMenu(false)} className="flex items-center gap-3 p-4 border-b border-glass-border bg-bg-secondary/50 hover:bg-bg-secondary transition-colors">
                      <Avatar src={profile?.avatar_url} name={myName} size={44} />
                      <span className="min-w-0">
                        <span className="block text-sm font-bold text-text-primary truncate">{myName}</span>
                        <span className="block truncate text-xs text-text-secondary">{user?.email}</span>
                        <span className="block truncate text-xs text-text-secondary">{roleName}</span>
                      </span>
                    </Link>
                    <div className="p-2">
                      <div className="px-3 py-2 flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="p-1.5 rounded-lg bg-bg-secondary text-text-secondary">
                            {theme === 'Dark' ? <Moon size={16} /> : <Sun size={16} />}
                          </div>
                          <span className="text-sm font-medium text-text-primary">Dark Mode</span>
                        </div>
                        <button
                          type="button" role="switch" aria-label="Dark mode" aria-checked={theme === 'Dark'}
                          onClick={() => setTheme(theme === 'Dark' ? 'Light' : 'Dark')}
                          className={`w-10 h-5 rounded-full transition-colors relative ${theme === 'Dark' ? 'bg-accent-primary' : 'bg-bg-secondary border border-glass-border'}`}
                        >
                          <motion.div
                            animate={{ x: theme === 'Dark' ? 20 : 2 }}
                            transition={{ type: "spring", stiffness: 500, damping: 30 }}
                            className="absolute top-1 w-3 h-3 rounded-full bg-white shadow-sm"
                          />
                        </button>
                      </div>
                      <div className="h-px bg-glass-border my-1" />
                      <Link to="/admin/profile" onClick={() => setShowAvatarMenu(false)} className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-text-primary hover:bg-bg-secondary transition-colors">
                        <UserRound size={16} /> My profile
                      </Link>
                      <button
                        onClick={() => { setShowAvatarMenu(false); setShowLogoutConfirm(true); }}
                        className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-bold text-red-700 dark:text-red-400 hover:bg-red-600/10 transition-colors"
                      >
                        <LogOut size={16} /> Log out
                      </button>
                    </div>
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </div>
        </header>

        {/* Content */}
        <main className="relative flex-1 overflow-y-auto p-4 md:p-6 bg-bg-primary">
          {country && <p role="status" className="mb-4 flex flex-wrap items-center gap-x-3 rounded-xl border border-glass-border bg-bg-card px-4 text-sm"><span className="py-2.5">{isGlobalPage(pathname, search) ? 'This page is the same for every country.' : <>Only <b>{country === 'XX' ? 'people without a known country' : countryName(country)}</b> is shown.</>}</span><button className="min-h-11 font-bold underline" onClick={() => chooseCountry(null)}>Show all countries</button></p>}
          <Fragment key={country ?? ''}>{page()}</Fragment>
        </main>
      </div>

      <LogoutConfirmModal 
        isOpen={showLogoutConfirm} 
        onClose={() => setShowLogoutConfirm(false)} 
        onConfirm={handleLogout} 
      />
    </div>
  );
}
