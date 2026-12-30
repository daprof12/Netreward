import MyShares from '@/components/MyShares';
import { pressOnKey } from '@/lib/pressOnKey';
import GettingStarted from '@/components/GettingStarted';
import { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { LogOut, Activity, Users, Zap, DollarSign, BarChart3, TrendingUp as TrendingUpIcon, Key, CheckCircle2, Code, MapPin, PieChart as PieIcon, Loader2, ShieldCheck, ShieldAlert, ShieldX, Clock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '@/stores/useAuthStore';
import { useSpStore } from '@/stores/useSpStore';
import { useSystemStore } from '@/stores/useSystemStore';
import { useCurrencyStore } from '@/stores/useCurrencyStore';
import { BarChart, Bar, AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import LogoutConfirmModal from '@/components/ui/LogoutConfirmModal';
import NotificationBell from '@/components/ui/NotificationBell';
import { useAnalyticsStore } from '@/stores/useAnalyticsStore';
import AnalyticsChart from '@/components/ui/AnalyticsChart';
import { useTelemetry } from '@/hooks/useTelemetry';
import EmptyState from '@/components/ui/EmptyState';
import { usePageTitle } from '@/hooks/usePageTitle';
import NrtAmount from '@/components/ui/NrtAmount';
import CampaignAnalyticsModal from '@/components/campaigns/CampaignAnalyticsModal';
import { AnimatePresence } from 'framer-motion';
import { getRoleKycStatus } from '@/lib/kycUtils';
import { Loaded } from '@/components/ServerNotice';

type TimeFilter = '24H' | '7D' | '3M' | 'All';

// Removed mockChartData in favor of live DB aggregated stats

export default function SpDashboard() {
  usePageTitle('SP Dashboard');
  const { user, role, active_role, profile, refreshProfile, signOut, setHasOnboarded } = useAuthStore();
  const { campaigns, services, profileLogo, profileId: spProfileId, storeApiKey } = useSpStore();
  const { convertNrt, getCurrencyDetails } = useCurrencyStore();
  const { campaignStats, fetchCampaignStats, isLoading: isStatsLoading } = useAnalyticsStore();
  const { spTelemetry, spHeatmap, isSpHeatmapLoading, isSpTelemetryLoading } = useTelemetry();

  const [chartView, setChartView] = useState<'campaigns' | 'checkout' | 'cashback'>('campaigns');
  const [chartType, setChartType] = useState<'area' | 'bar'>('area');
  const [timeFilter, setTimeFilter] = useState<TimeFilter>('24H');
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [activeServiceIndex, setActiveServiceIndex] = useState(0);
  const [viewingCampaignDetails, setViewingCampaignDetails] = useState<any | null>(null);

  // Usage has been paid out from a campaign, so reports are arriving.
  const derivedSdkStatus = campaigns.some(c => Number(c.spentNrt) > 0) ? 'receiving_data' : services.length > 0 ? 'no_data_yet' : 'not_integrated';

  const carouselRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [startX, setStartX] = useState(0);
  const [scrollLeft, setScrollLeft] = useState(0);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (!carouselRef.current) return;
    setIsDragging(true);
    setStartX(e.pageX - carouselRef.current.offsetLeft);
    setScrollLeft(carouselRef.current.scrollLeft);
  };

  const handleMouseLeave = () => {
    setIsDragging(false);
  };

  const handleMouseUp = () => {
    setIsDragging(false);
    snapToNearest();
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging || !carouselRef.current) return;
    e.preventDefault();
    const x = e.pageX - carouselRef.current.offsetLeft;
    const walk = (x - startX) * 1.5;
    carouselRef.current.scrollLeft = scrollLeft - walk;
  };

  const snapToNearest = () => {
    if (!carouselRef.current) return;
    const scrollLeftVal = carouselRef.current.scrollLeft;
    const width = carouselRef.current.clientWidth;
    const index = Math.round(scrollLeftVal / width);
    setActiveServiceIndex(index);
    carouselRef.current.scrollTo({
      left: index * width,
      behavior: 'smooth'
    });
  };

  const handleScroll = () => {
    if (!carouselRef.current || isDragging) return;
    const scrollLeftVal = carouselRef.current.scrollLeft;
    const width = carouselRef.current.clientWidth;
    if (width > 0) {
      const index = Math.round(scrollLeftVal / width);
      if (index !== activeServiceIndex && index >= 0 && index < services.length) {
        setActiveServiceIndex(index);
      }
    }
  };

  const handleDotClick = (index: number) => {
    setActiveServiceIndex(index);
    carouselRef.current?.scrollTo({
      left: index * (carouselRef.current.clientWidth || 0),
      behavior: 'smooth'
    });
  };

  useEffect(() => {
    refreshProfile();
    if (spProfileId) {
      fetchCampaignStats(spProfileId, timeFilter === '24H' ? 1 : timeFilter === '7D' ? 7 : 90);
    }
  }, [spProfileId, timeFilter, refreshProfile, fetchCampaignStats]);

  const runningCampaigns = campaigns
    .filter(c => c.status === 'active')
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const handleLogout = async () => {
    await signOut();
    setHasOnboarded(false);
  };

  const chartData = campaignStats.map(s => ({
    name: new Date(s.date).toLocaleDateString(undefined, { weekday: 'short' }),
    value: chartView === 'campaigns' ? s.total_users_reached :
      chartView === 'cashback' ? Number(s.total_nrt_distributed) * 0.1 :
        Number(s.total_nrt_distributed),
  }));

  // Aggregated totals
  const totalNrtDistributed = campaignStats.reduce((sum, stat) => sum + Number(stat.total_nrt_distributed || 0), 0);
  const totalUsersReached = campaignStats.reduce((sum, stat) => sum + Number(stat.total_users_reached || 0), 0);
  const revenueNrt = totalNrtDistributed * 0.10;

  // Get time-based greeting
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const displayName = profile?.display_name || user?.user_metadata?.display_name || user?.email?.split('@')[0] || 'User';


  return (
    <motion.div
      className="space-y-6 pb-24 p-4 pt-8"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3 }}
    >
      <div className="flex justify-between items-center">
        <div>
          <p className="text-sm text-text-secondary">{greeting} 👋</p>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-text-primary capitalize">{profile?.display_name || user?.email?.split('@')[0] || 'Partner'}</h1>
            {getRoleKycStatus(profile, active_role === 'store' ? 'store' : 'sp') === 'verified' ? (
              <span className="flex items-center gap-1 px-2 py-0.5 bg-green-500/10 text-green-500 text-xs font-black rounded-md border border-green-500/20 tracking-tighter">
                <ShieldCheck size={12} />
                {active_role === 'store' ? 'STORE' : 'SP'}
              </span>
            ) : getRoleKycStatus(profile, active_role === 'store' ? 'store' : 'sp') === 'pending' ? (
              <span className="flex items-center gap-1 px-2 py-0.5 bg-amber-500/10 text-amber-500 text-xs font-black rounded-md border border-amber-500/20 tracking-tighter">
                <Clock size={12} />
                PENDING REVIEW
              </span>
            ) : getRoleKycStatus(profile, active_role === 'store' ? 'store' : 'sp') === 'rejected' ? (
              <span className="flex items-center gap-1 px-2 py-0.5 bg-red-500/10 text-red-500 text-xs font-black rounded-md border border-red-500/20 tracking-tighter">
                <ShieldAlert size={12} />
                REJECTED
              </span>
            ) : (
              <span className="flex items-center gap-1 px-2 py-0.5 bg-text-secondary/10 text-text-secondary text-xs font-black rounded-md border border-glass-border tracking-tighter">
                <ShieldAlert size={12} />
                UNVERIFIED {active_role === 'store' ? 'STORE' : 'SP'}
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-3">
          <NotificationBell />
          <Link to="/settings" className="w-11 h-11 rounded-full bg-accent-primary flex items-center justify-center text-primary-foreground font-bold text-sm shadow-md uppercase overflow-hidden border-2 border-glass-border">
            {profileLogo ? (
              <img src={profileLogo} alt="" className="w-full h-full object-cover" />
            ) : (
              (profile?.display_name || displayName)[0]
            )}
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="glass p-4 rounded-2xl border border-glass-border">
          <Activity size={20} className="text-accent-primary mb-2" />
          <p className="text-xs text-text-secondary font-medium">NRT Distributed</p>
          <h3 className="text-xl font-bold text-text-primary">
            {isStatsLoading ? <Loader2 size={16} className="animate-spin text-text-secondary" /> : totalNrtDistributed.toLocaleString(undefined, { maximumFractionDigits: 2 })}
          </h3>
        </div>
        <Link to="/campaigns?tab=campaigns" className="glass p-4 rounded-2xl border border-glass-border active:scale-95 transition-transform block">
          <Zap size={20} className="text-amber-500 mb-2" />
          <p className="text-xs text-text-secondary font-medium">Active Campaigns</p>
          <h3 className="text-xl font-bold text-text-primary">{runningCampaigns.length}</h3>
        </Link>
        <div className="glass p-4 rounded-2xl border border-glass-border">
          <Users size={20} className="text-blue-500 mb-2" />
          <p className="text-xs text-text-secondary font-medium">Users Reached</p>
          <h3 className="text-xl font-bold text-text-primary">
            {isStatsLoading ? <Loader2 size={16} className="animate-spin text-text-secondary" /> : totalUsersReached.toLocaleString()}
          </h3>
        </div>
        <div className="glass p-4 rounded-2xl border border-glass-border">
          <DollarSign size={20} className="text-emerald-500 mb-2" />
          <p className="text-xs text-text-secondary font-medium">Revenue (10%)</p>
          <h3 className="text-xl font-bold text-text-primary">
            {isStatsLoading ? (
              <Loader2 size={16} className="animate-spin text-text-secondary" />
            ) : (
              `${getCurrencyDetails().symbol}${((revenueNrt * getCurrencyDetails().rate)).toLocaleString(undefined, { maximumFractionDigits: 2 })}`
            )}
          </h3>
        </div>
      </div>

      <GettingStarted seller={{ role: 'sp', items: services, campaigns }} />

      <MyShares />

      {/* SDK Integration Status Card */}
      <div className="bg-bg-card border border-glass-border rounded-[20px] p-5 mt-6 relative overflow-hidden group">
        <div className="absolute top-0 right-0 w-32 h-32 bg-accent-primary/5 rounded-full blur-2xl -mr-10 -mt-10 pointer-events-none" />

        {getRoleKycStatus(profile, active_role === 'store' ? 'store' : 'sp') !== 'verified' ? (
          <div className="flex flex-col text-center items-center py-4">
            <div className="w-16 h-16 bg-bg-secondary rounded-full flex items-center justify-center mb-4">
              {getRoleKycStatus(profile, active_role === 'store' ? 'store' : 'sp') === 'pending' ? (
                <ShieldAlert size={32} className="text-amber-500" />
              ) : getRoleKycStatus(profile, active_role === 'store' ? 'store' : 'sp') === 'rejected' ? (
                <ShieldX size={32} className="text-red-500" />
              ) : (
                <Code size={32} className="text-text-secondary opacity-50" />
              )}
            </div>
            <h3 className="font-bold text-lg mb-2">
              {getRoleKycStatus(profile, active_role === 'store' ? 'store' : 'sp') === 'pending' ? `${active_role === 'store' ? 'Store' : 'SP'} Verification Under Review` :
               getRoleKycStatus(profile, active_role === 'store' ? 'store' : 'sp') === 'rejected' ? `${active_role === 'store' ? 'Store' : 'SP'} Verification Rejected` :
               `${active_role === 'store' ? 'Store' : 'SP'} Verification Required`}
            </h3>
            <p className="text-sm text-text-secondary max-w-md mx-auto mb-6 leading-relaxed">
              {getRoleKycStatus(profile, active_role === 'store' ? 'store' : 'sp') === 'pending'
                ? `Your ${active_role === 'store' ? 'Store' : 'Service Provider'} KYC application is being reviewed by our team. You will be notified once approved.`
                : getRoleKycStatus(profile, active_role === 'store' ? 'store' : 'sp') === 'rejected'
                ? `Your ${active_role === 'store' ? 'Store' : 'SP'} verification was rejected. Please review the feedback and resubmit your application.`
                : `Complete your ${active_role === 'store' ? 'Store' : 'Service Provider'} verification to access the full dashboard and manage campaigns.`}
            </p>
            <Link to="/settings/kyc" state={{ targetRole: active_role === 'store' ? 'store' : 'sp' }} className="w-full sm:w-auto px-8 py-3.5 bg-accent-primary text-primary-foreground font-bold rounded-xl shadow-lg active:scale-95 transition-all inline-block text-center">
              {getRoleKycStatus(profile, active_role === 'store' ? 'store' : 'sp') === 'rejected' ? `Resubmit ${active_role === 'store' ? 'Store' : 'SP'} Verification` : getRoleKycStatus(profile, active_role === 'store' ? 'store' : 'sp') === 'pending' ? 'View Verification Status' : `Start ${active_role === 'store' ? 'Store' : 'SP'} Verification`}
            </Link>
          </div>
        ) : (
          <>
            {/* Top row: Status + Connected indicator (absolute positioned) */}
            <div className="flex justify-between items-start mb-4">
              <div>
                <h3 className="font-bold flex items-center gap-2">
                  <Code size={18} className="text-accent-primary" />
                  Usage Reporting
                </h3>
                <p className="text-xs text-text-secondary mt-1 max-w-[250px]">
                  Your server must report your users' data usage, or they earn nothing from your campaigns. Earn {useSystemStore.getState().settings.spCashbackPercentage}% NRT back.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <span className={`text-xs uppercase tracking-wider font-bold px-2 py-0.5 rounded-md ${derivedSdkStatus === 'receiving_data' ? 'bg-green-500/10 text-green-500' :
                  derivedSdkStatus === 'no_data_yet' ? 'bg-amber-500/10 text-amber-500' :
                    'bg-text-secondary/10 text-text-secondary'
                  }`}>
                  {derivedSdkStatus.replace(/_/g, ' ')}
                </span>
                {derivedSdkStatus === 'receiving_data' && (
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-green-500"></span>
                  </span>
                )}
              </div>
            </div>

            {/* Service API Key Carousel */}
            <div className="flex flex-col gap-3">
              {active_role === 'store' ? (
                 <div className="flex items-center justify-between bg-bg-secondary/50 rounded-xl p-3 border border-glass-border">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <div className="w-8 h-8 rounded-full bg-accent-primary/10 flex items-center justify-center shrink-0">
                        <Key size={14} className="text-accent-primary" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-text-secondary uppercase tracking-wider mb-0.5 truncate">
                          Data Distributor API Key
                        </p>
                        <div role="button" tabIndex={0} onKeyDown={pressOnKey} 
                          className="touch group/key flex items-center gap-2 cursor-pointer active:scale-95 transition-transform"
                          onClick={(e) => {
                            e.preventDefault();
                            if (storeApiKey) {
                              navigator.clipboard.writeText(storeApiKey);
                              const el = e.currentTarget;
                              const orig = el.innerHTML;
                              el.innerHTML = '<span class="text-xs text-green-500 font-bold">Copied!</span>';
                              setTimeout(() => { el.innerHTML = orig; }, 1000);
                            }
                          }}
                          title="Click to copy full API Key"
                        >
                          <code className="text-xs font-mono text-text-primary bg-bg-primary/50 px-2 py-1 rounded-md border border-glass-border">
                            {storeApiKey
                              ? `${storeApiKey.slice(0, 12)}••••${storeApiKey.slice(-4)}`
                              : 'Generating key...'}
                          </code>
                        </div>
                      </div>
                    </div>
                  </div>
              ) : services.length > 0 ? (
                <>
                  <div className="w-full overflow-hidden">
                    <div
                      ref={carouselRef}
                      onScroll={handleScroll}
                      onMouseDown={handleMouseDown}
                      onMouseLeave={handleMouseLeave}
                      onMouseUp={handleMouseUp}
                      onMouseMove={handleMouseMove}
                      className="flex overflow-x-auto snap-x snap-mandatory scrollbar-none cursor-grab active:cursor-grabbing select-none"
                    >
                      {services.map((item, i) => (
                        <div key={item.id || i} className="w-full shrink-0 snap-start snap-always pr-1">
                          <div className="flex items-center justify-between bg-bg-secondary/50 rounded-xl p-3 border border-glass-border">
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                              <div className="w-8 h-8 rounded-full bg-accent-primary/10 flex items-center justify-center shrink-0">
                                {item?.logoUrl ? (
                                  <img src={item.logoUrl} alt="" className="w-full h-full rounded-full object-cover" />
                                ) : (
                                  <Key size={14} className="text-accent-primary" />
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-bold text-text-secondary uppercase tracking-wider mb-0.5 truncate">
                                  {item?.name || 'Service'}
                                </p>
                                <div role="button" tabIndex={0} onKeyDown={pressOnKey} 
                                  className="touch group/key flex items-center gap-2 cursor-pointer active:scale-95 transition-transform"
                                  onClick={(e) => {
                                    e.preventDefault();
                                    if (item?.apiKey) {
                                      navigator.clipboard.writeText(item.apiKey);
                                      // Could add a toast here, but simple visual feedback for now
                                      const el = e.currentTarget;
                                      const orig = el.innerHTML;
                                      el.innerHTML = '<span class="text-xs text-green-500 font-bold">Copied!</span>';
                                      setTimeout(() => { el.innerHTML = orig; }, 1000);
                                    }
                                  }}
                                  title="Click to copy full API Key"
                                >
                                  <code className="text-xs font-mono text-text-primary bg-bg-primary/50 px-2 py-1 rounded-md border border-glass-border">
                                    {item?.apiKey
                                      ? `${item.apiKey.slice(0, 12)}••••${item.apiKey.slice(-4)}`
                                      : 'No API key'}
                                  </code>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Dot indicators */}
                  {services.length > 1 && (
                    <div className="flex items-center justify-center gap-1.5">
                      {services.map((_, i) => (
                        <button aria-label={`Show ${i + 1}`}
                          key={i}
                          onClick={() => handleDotClick(i)}
                          className={`transition-all duration-200 rounded-full ${i === activeServiceIndex
                            ? 'w-4 h-1.5 bg-accent-primary'
                            : 'w-1.5 h-1.5 bg-text-secondary/30 hover:bg-text-secondary/50'
                            }`}
                        />
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <Loaded of="services sp_profiles"><div className="flex items-center justify-between bg-bg-secondary/50 rounded-xl p-3 border border-glass-border">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-accent-primary/10 flex items-center justify-center">
                      <Key size={14} className="text-accent-primary" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-text-secondary uppercase tracking-wider mb-0.5">No Services</p>
                      <Link to="/campaigns/create-service" className="text-xs text-text-secondary hover:text-accent-primary">Create a service to get your API key</Link>
                    </div>
                  </div>
                </div></Loaded>
              )}

              <div className="flex justify-between items-center text-xs">
                <div className="flex items-center gap-1.5 text-text-secondary">
                  <Activity size={14} />
                  <span>Usage reports: <strong className="text-text-primary">{derivedSdkStatus === 'receiving_data' ? 'Received' : 'None yet'}</strong></span>
                </div>
                <Link to="/documentation/sdk" className="text-accent-primary font-bold hover:underline">View Documentation</Link>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Advanced Analytics Grid */}
      <div className="grid grid-cols-1 gap-6">
        {/* Campaign ROI & Performance */}
        <div className="glass rounded-[24px] p-6 border border-glass-border space-y-6">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-lg flex items-center gap-2">
              <TrendingUpIcon size={20} className="text-accent-primary" />
              Campaign ROI
            </h3>
          </div>

          {isSpTelemetryLoading ? (
            <div className="flex justify-center py-8"><Loader2 className="animate-spin text-text-secondary" /></div>
          ) : (!spTelemetry || spTelemetry.length === 0) ? (
            <EmptyState
              icon={<TrendingUpIcon size={24} />}
              title="Insufficient Data" of="get_sp_telemetry_insights sp_profiles"
              message="This fills in once people use your service through a campaign."
              className="border-none bg-transparent"
            />
          ) : (
            <>
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-bg-secondary/30 p-4 rounded-2xl border border-glass-border">
                  <p className="text-xs text-text-secondary font-black uppercase mb-1">Sessions Rewarded</p>
                  <h4 className="text-xl font-black text-text-primary">
                    {(100 * spTelemetry.reduce((n, t) => n + t.conversions, 0) / Math.max(1, spTelemetry.reduce((n, t) => n + t.views, 0))).toFixed(1)}%
                  </h4>
                  <p className="text-xs text-green-500 font-bold mt-1">Last 30 days</p>
                </div>
                <div className="bg-bg-secondary/30 p-4 rounded-2xl border border-glass-border">
                  <p className="text-xs text-text-secondary font-black uppercase mb-1">NRT per Rewarded Session</p>
                  <h4 className="text-xl font-black text-text-primary">
                    {(spTelemetry.reduce((n, t) => n + Number(t.total_cost_nrt), 0) / Math.max(1, spTelemetry.reduce((n, t) => n + t.conversions, 0))).toFixed(3)} NRT
                  </h4>
                  <p className="text-xs text-blue-500 font-bold mt-1">Last 30 days</p>
                </div>
              </div>

              <div className="space-y-3">
                <p className="text-xs font-bold text-text-secondary uppercase">Top Regions</p>
                {Object.entries(
                  spTelemetry.reduce((acc, t) => {
                    acc[t.country] = (acc[t.country] || 0) + t.views;
                    return acc;
                  }, {} as Record<string, number>)
                ).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([country, views], i) => (
                  <div key={country} className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className={`w-2 h-2 rounded-full ${i === 0 ? 'bg-green-500' : i === 1 ? 'bg-blue-500' : 'bg-purple-500'}`} />
                      <span className="text-sm font-semibold">{country}</span>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className="text-xs text-text-secondary">{views} sessions</span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Demographic Breakdown */}
        <div className="glass rounded-[24px] p-6 border border-glass-border space-y-6">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-lg flex items-center gap-2">
              <PieIcon size={20} className="text-accent-primary" />
              Audience Insights
            </h3>
          </div>

          {isSpTelemetryLoading ? (
            <div className="flex justify-center py-8"><Loader2 className="animate-spin text-text-secondary" /></div>
          ) : (!spTelemetry || spTelemetry.length === 0) ? (
            <EmptyState
              icon={<Users size={24} />}
              title="Insufficient Data" of="get_sp_telemetry_insights sp_profiles"
              message="This fills in once people use your service through a campaign."
              className="border-none bg-transparent"
            />
          ) : (() => {
            const totalViews = spTelemetry.reduce((s, t) => s + t.views, 0);
            if (totalViews === 0) return <EmptyState icon={<Users size={24} />} title="No sessions yet" of="get_sp_telemetry_insights sp_profiles" message="Nobody has used your service through a campaign yet." className="border-none bg-transparent" />;

            const share = (type: string) => ((100 * spTelemetry.filter(t => t.device_type === type).reduce((s, t) => s + t.views, 0)) / totalViews).toFixed(1);

            const categories = Array.from(new Set(spTelemetry.map(t => t.interest_category).filter(Boolean)));

            return (
              <div className="space-y-5">
                <div>
                  <div className="flex justify-between text-xs font-bold mb-2 uppercase text-text-secondary">
                    <span>Device Types</span>
                    <span>% Total</span>
                  </div>
                  <div className="space-y-2">
                    {[
                      { label: 'Mobile App', value: share('Mobile App'), color: 'bg-accent-primary' },
                      { label: 'Chrome Extension', value: share('Chrome Extension'), color: 'bg-[#3B82F6]' },
                      { label: 'Desktop App', value: share('Desktop App'), color: 'bg-[#8B5CF6]' },
                      { label: 'Partner Report', value: share('Partner Report'), color: 'bg-[#F59E0B]' },
                      { label: 'Other', value: share('Other'), color: 'bg-text-secondary' },
                    ].map(item => (
                      <div key={item.label} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span>{item.label}</span>
                          <span className="font-bold">{item.value}%</span>
                        </div>
                        <div className="h-1.5 w-full bg-bg-secondary rounded-full overflow-hidden">
                          <div className={`h-full ${item.color}`} style={{ width: `${item.value}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-4 border-t border-glass-border">
                  <div className="flex items-center gap-2 text-xs text-text-secondary mb-3">
                    <MapPin size={14} />
                    <span className="font-bold uppercase">Campaigns</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {categories.map(tag => (
                      <span key={tag} className="px-3 py-1 bg-bg-secondary border border-glass-border rounded-full text-xs font-bold text-text-primary">
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      </div>

      {/* Activity Heatmap — GitHub-style */}
      <div className="glass rounded-[24px] p-5 border border-glass-border">
        <div className="flex justify-between items-center mb-4">
          <div>
            <h3 className="font-bold text-sm">Platform Activity</h3>
            <p className="text-xs text-text-secondary">NRT distribution over the last 16 weeks</p>
          </div>
          <div className="flex items-center gap-1 text-xs text-text-secondary">
            <span>Less</span>
            <div className="w-[10px] h-[10px] rounded-[2px] bg-bg-secondary" />
            <div className="w-[10px] h-[10px] rounded-[2px]" style={{ backgroundColor: 'rgba(var(--accent-primary-rgb), 0.25)' }} />
            <div className="w-[10px] h-[10px] rounded-[2px]" style={{ backgroundColor: 'rgba(var(--accent-primary-rgb), 0.5)' }} />
            <div className="w-[10px] h-[10px] rounded-[2px]" style={{ backgroundColor: 'rgba(var(--accent-primary-rgb), 0.75)' }} />
            <div className="w-[10px] h-[10px] rounded-[2px] bg-accent-primary" />
            <span>More</span>
          </div>
        </div>

        {isSpHeatmapLoading ? (
          <div className="flex justify-center py-6"><Loader2 className="animate-spin text-text-secondary" /></div>
        ) : (!spHeatmap || spHeatmap.length === 0) ? (
          <EmptyState
            icon={<Activity size={24} />}
            title="No Platform Activity" of="get_sp_platform_activity_heatmap sp_profiles"
            message="Your platform activity will appear here once users start engaging with your campaigns."
            className="border-none bg-transparent"
          />
        ) : (
          <div className="flex gap-[3px] overflow-x-auto pb-2 scrollbar-hide">
            {/* Day labels */}
            <div className="flex flex-col gap-[3px] pr-1 shrink-0 w-6">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
                <div key={day} className="flex-1 flex items-center justify-end">
                  <span className="text-xs text-text-secondary leading-none">{day}</span>
                </div>
              ))}
            </div>
            {/* Grid — weeks x 7 days, fills full width */}
            <div className="flex gap-[3px] flex-1 min-w-0">
              {[...Array(16)].map((_, weekIndex) => (
                <div key={weekIndex} className="flex-1 min-w-0 flex flex-col gap-[3px]">
                  {[...Array(7)].map((_, dayIndex) => {
                    const dataIndex = weekIndex * 7 + dayIndex;
                    const dayData = spHeatmap[dataIndex];
                    if (!dayData) return <div key={dayIndex} className="aspect-square w-full rounded-[2px] bg-bg-secondary/20" />;

                    const intensity = dayData.intensity;
                    return (
                      <div
                        key={dayIndex}
                        title={`${dayData.activity_date}: ${dayData.value} NRT Distributed`}
                        className="aspect-square w-full rounded-[2px] transition-colors hover:ring-1 hover:ring-text-secondary/30"
                        style={{
                          backgroundColor: intensity === 4 ? 'var(--accent-primary)' :
                            intensity === 3 ? 'rgba(var(--accent-primary-rgb), 0.75)' :
                              intensity === 2 ? 'rgba(var(--accent-primary-rgb), 0.5)' :
                                intensity === 1 ? 'rgba(var(--accent-primary-rgb), 0.25)' :
                                  'rgba(128, 128, 128, 0.15)'
                        }}
                      />
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="glass rounded-[20px] p-5 border border-glass-border mt-6">
        <div className="flex flex-col gap-3 mb-6">
          <div className="flex justify-between items-center">
            <h3 className="font-semibold text-lg">Analytics</h3>
            <div className="flex gap-1 bg-bg-secondary p-1 rounded-lg">
              <button aria-label="Area chart"
                onClick={() => setChartType('area')}
                className={`p-1.5 rounded-md transition-colors touch ${chartType === 'area' ? 'bg-accent-primary text-white' : 'text-text-secondary'}`}
              >
                <TrendingUpIcon size={14} />
              </button>
              <button aria-label="Bar chart"
                onClick={() => setChartType('bar')}
                className={`p-1.5 rounded-md transition-colors touch ${chartType === 'bar' ? 'bg-accent-primary text-white' : 'text-text-secondary'}`}
              >
                <BarChart3 size={14} />
              </button>
            </div>
          </div>

          <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide">
            <button
              onClick={() => setChartView('campaigns')}
              className={`touch px-3 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap transition-colors ${chartView === 'campaigns' ? 'bg-[#2563EB] text-white' : 'bg-bg-secondary text-text-secondary'}`}
            >
              Campaign
            </button>
            <button
              onClick={() => setChartView('checkout')}
              className={`touch px-3 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap transition-colors ${chartView === 'checkout' ? 'bg-[#10B981] text-white' : 'bg-bg-secondary text-text-secondary'}`}
            >
              Checkout
            </button>
            <button
              onClick={() => setChartView('cashback')}
              className={`touch px-3 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap transition-colors ${chartView === 'cashback' ? 'bg-[#8B5CF6] text-white' : 'bg-bg-secondary text-text-secondary'}`}
            >
              Cashback
            </button>
          </div>
        </div>

        <div className="h-48 w-full relative">
          {isStatsLoading && (
            <div className="absolute inset-0 z-10 flex items-center justify-center bg-bg-card/50 backdrop-blur-[1px] rounded-xl">
              <Loader2 className="w-6 h-6 text-accent-primary animate-spin" />
            </div>
          )}
          {chartData.length === 0 || chartData.every(d => d.value === 0) ? (
            <div className="absolute inset-0 flex items-center justify-center border border-glass-border rounded-xl">
              <EmptyState
                icon={<BarChart3 size={24} />}
                title="No Analytics Data" of="get_sp_campaign_stats campaigns sp_profiles"
                message="Your timeline data will populate once your campaigns are active."
                className="border-none bg-transparent"
              />
            </div>
          ) : (
            <AnalyticsChart
              data={chartData}
              type={chartType}
              color={chartView === 'campaigns' ? '#3B82F6' : chartView === 'checkout' ? '#10B981' : '#8B5CF6'}
              yAxisFormatter={(val) => val >= 1000 ? `${(val / 1000).toFixed(1)}k` : val.toString()}
              tooltipFormatter={(val) => chartView === 'campaigns' ? `${val} Users` : `${val.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 6 })} NRT`}
            />
          )}
        </div>

        {/* Time filter bar */}
        <div className="flex bg-bg-secondary p-1 rounded-lg mt-4">
          {(['24H', '7D', '3M', 'All'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setTimeFilter(f)}
              className={`flex-1 py-1.5 text-xs font-bold rounded-md transition-all ${timeFilter === f
                ? 'bg-accent-primary text-white shadow-sm'
                : 'text-text-secondary hover:text-text-primary'
                }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-4 mt-6">
        <div className="flex justify-between items-end">
          <h3 className="font-semibold text-lg">Live Campaigns</h3>
          <Link to="/campaigns?tab=campaigns" className="text-accent-primary text-sm font-medium">Manage</Link>
        </div>

        {runningCampaigns.length === 0 ? (
          <Loaded of="campaigns services sp_profiles"><div className="glass p-8 rounded-xl border border-glass-border flex flex-col items-center justify-center text-center">
            <Zap size={32} className="text-text-secondary mb-3 opacity-20" />
            <p className="text-sm text-text-secondary">No active campaigns running.</p>
            <Link to="/campaigns?tab=campaigns" className="text-accent-primary text-xs font-bold mt-2">Create one now</Link>
          </div></Loaded>
        ) : (
          runningCampaigns.slice(0, 3).map((camp) => (
            <button
              key={camp.id}
              onClick={() => setViewingCampaignDetails(camp)}
              className="w-full text-left glass p-4 rounded-xl border border-glass-border flex justify-between items-center active:scale-[0.98] transition-transform hover:bg-glass-bg"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-bg-primary border border-glass-border flex items-center justify-center overflow-hidden shrink-0">
                  {camp.logo_url ? (
                    <img src={camp.logo_url} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-sm font-bold text-accent-primary uppercase">{camp.name?.[0]}</span>
                  )}
                </div>
                <div>
                  <h4 className="font-semibold text-text-primary text-sm">{camp.name}</h4>
                  <p className="text-xs text-text-secondary mt-1 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-accent-primary animate-pulse"></span>
                    Running
                  </p>
                </div>
              </div>
              <div className="text-right">
                <p className="font-semibold text-accent-primary text-sm">{camp.spentNrt} NRT</p>
                <p className="text-xs text-text-secondary">budget spent</p>
              </div>
            </button>
          ))
        )}
      </div>

      <LogoutConfirmModal
        isOpen={showLogoutConfirm}
        onClose={() => setShowLogoutConfirm(false)}
        onConfirm={handleLogout}
      />

      {/* Analytics Modal Component */}
      <AnimatePresence>
        {viewingCampaignDetails && (
          <CampaignAnalyticsModal
            campaign={viewingCampaignDetails}
            onClose={() => setViewingCampaignDetails(null)}
          />
        )}
      </AnimatePresence>
    </motion.div>
  );
}
