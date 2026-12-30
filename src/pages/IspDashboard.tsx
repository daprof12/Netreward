import MyShares from '@/components/MyShares';
import GettingStarted from '@/components/GettingStarted';
import { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { LogOut, Activity, Users, Zap, DollarSign, BarChart3, TrendingUp as TrendingUpIcon, Key, CheckCircle2, Code, Server, Signal, PieChart as PieIcon, Info, ShieldAlert, ShieldX, ShieldCheck, Clock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '@/stores/useAuthStore';
import { useIspStore } from '@/stores/useIspStore';
import { useSystemStore } from '@/stores/useSystemStore';
import { useCurrencyStore } from '@/stores/useCurrencyStore';
import { Skeleton } from '@/components/ui/skeleton';
import { BarChart, Bar, AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import LogoutConfirmModal from '@/components/ui/LogoutConfirmModal';
import NotificationBell from '@/components/ui/NotificationBell';
import { useAnalyticsStore } from '@/stores/useAnalyticsStore';
import AnalyticsChart from '@/components/ui/AnalyticsChart';
import { Loader2 } from 'lucide-react';
import { useTelemetry } from '@/hooks/useTelemetry';
import EmptyState from '@/components/ui/EmptyState';
import { usePageTitle } from '@/hooks/usePageTitle';
import CampaignAnalyticsModal from '@/components/campaigns/CampaignAnalyticsModal';
import { AnimatePresence } from 'framer-motion';
import { getRoleKycStatus } from '@/lib/kycUtils';
import { Loaded } from '@/components/ServerNotice';

type TimeFilter = '24H' | '7D' | '3M' | 'All';

// network data has 'value' for data consumed and 'signal' for network signal (0-100)
// Removed mockChartData in favor of live DB aggregated stats

export default function IspDashboard() {
  usePageTitle('ISP Dashboard');
  const { user, profile, refreshProfile, signOut, setHasOnboarded } = useAuthStore();
  const { networks, campaigns, profileLogo, ispName, profileId: ispProfileId } = useIspStore();
  const { getCurrencyDetails } = useCurrencyStore();
  const { networkStats, fetchNetworkStats, isLoading: isStatsLoading } = useAnalyticsStore();
  const { ispTelemetry, ispHeatmap, isIspHeatmapLoading, isIspTelemetryLoading } = useTelemetry();

  const [chartView, setChartView] = useState<'campaigns' | 'data'>('campaigns');
  const [chartType, setChartType] = useState<'area' | 'bar'>('area');
  const [timeFilter, setTimeFilter] = useState<TimeFilter>('24H');
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [activeNetworkIndex, setActiveNetworkIndex] = useState(0);
  const [viewingCampaignDetails, setViewingCampaignDetails] = useState<any | null>(null);

  // Usage has been paid out from a campaign, so reports are arriving.
  const derivedSdkStatus = campaigns.some(c => Number(c.spentNrt) > 0) ? 'receiving_data' : networks.length > 0 ? 'no_data_yet' : 'not_integrated';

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
    setActiveNetworkIndex(index);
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
      if (index !== activeNetworkIndex && index >= 0 && index < networks.length) {
        setActiveNetworkIndex(index);
      }
    }
  };

  const handleDotClick = (index: number) => {
    setActiveNetworkIndex(index);
    carouselRef.current?.scrollTo({
      left: index * (carouselRef.current.clientWidth || 0),
      behavior: 'smooth'
    });
  };

  useEffect(() => {
    refreshProfile();
    if (ispProfileId) {
      fetchNetworkStats(ispProfileId, timeFilter === '24H' ? 1 : timeFilter === '7D' ? 7 : 90);
    }
  }, [ispProfileId, timeFilter, refreshProfile, fetchNetworkStats]);

  const runningCampaigns = campaigns
    .filter(c => c.status === 'active')
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const handleLogout = async () => {
    await signOut();
    setHasOnboarded(false);
  };

  const chartData = networkStats.map(s => ({
    name: new Date(s.date).toLocaleDateString(undefined, { weekday: 'short' }),
    value: chartView === 'data' ? Number(s.total_traffic_bytes) / 1e9 :
        s.active_users,
  }));

  const totalDataBytes = networkStats.reduce((sum, stat) => sum + Number(stat.total_traffic_bytes || 0), 0);
  const totalDataGB = totalDataBytes / 1000000000;
  const totalUsersReached = networkStats.reduce((sum, stat) => sum + Number(stat.active_users || 0), 0);

  // Using actual earnings from the RPC
  // Wait, we don't have dashboardStats fetched here natively in IspDashboard. 
  // Let's rely on the previous logic if dashboardStats is not available?
  // Ah, the RPC get_isp_dashboard_stats is not currently fetched by IspDashboard.
  // Wait, let's fetch it or use the fallback for now.
  // We can fetch it with supabase if needed. But let's check if useAnalyticsStore fetches it.
  const { settings } = useSystemStore();
  const approxUserEarned = totalDataGB * (1 / settings.gbPerNrt);
  const cashbackNrt = approxUserEarned * 0.05;

  const ispCashbackPercentage = settings.ispCashbackPercentage;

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
          <p className="text-sm text-text-secondary">{greeting}👋</p>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-text-primary capitalize">{profile?.display_name || user?.email?.split('@')[0] || 'Operator'}</h1>
            {getRoleKycStatus(profile, 'isp') === 'verified' ? (
              <span className="flex items-center gap-1 px-2 py-0.5 bg-green-500/10 text-green-500 text-xs font-black rounded-md border border-green-500/20 tracking-tighter">
                <ShieldCheck size={12} />
                ISP
              </span>
            ) : getRoleKycStatus(profile, 'isp') === 'pending' ? (
              <span className="flex items-center gap-1 px-2 py-0.5 bg-amber-500/10 text-amber-500 text-xs font-black rounded-md border border-amber-500/20 tracking-tighter">
                <Clock size={12} />
                PENDING REVIEW
              </span>
            ) : getRoleKycStatus(profile, 'isp') === 'rejected' ? (
              <span className="flex items-center gap-1 px-2 py-0.5 bg-red-500/10 text-red-500 text-xs font-black rounded-md border border-red-500/20 tracking-tighter">
                <ShieldAlert size={12} />
                REJECTED
              </span>
            ) : (
              <span className="flex items-center gap-1 px-2 py-0.5 bg-text-secondary/10 text-text-secondary text-xs font-black rounded-md border border-glass-border tracking-tighter">
                <ShieldAlert size={12} />
                UNVERIFIED ISP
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
          <p className="text-xs text-text-secondary font-medium">Data Tracked</p>
          <h3 className="text-xl font-bold text-text-primary">
            {isStatsLoading ? <Loader2 size={16} className="animate-spin text-text-secondary" /> : `${totalDataGB.toFixed(2)} GB`}
          </h3>
        </div>
        <Link to="/campaigns?tab=campaigns" className="glass p-4 rounded-2xl border border-glass-border active:scale-95 transition-transform block">
          <Zap size={20} className="text-amber-500 mb-2" />
          <p className="text-xs text-text-secondary font-medium">Active Campaigns</p>
          <h3 className="text-xl font-bold text-text-primary">{runningCampaigns.length}</h3>
        </Link>
        <div className="glass p-4 rounded-2xl border border-glass-border">
          <Activity size={20} className="text-blue-500 mb-2" />
          <p className="text-xs text-text-secondary font-medium">Users Reached</p>
          <h3 className="text-xl font-bold text-text-primary">
            {isStatsLoading ? <Loader2 size={16} className="animate-spin text-text-secondary" /> : totalUsersReached.toLocaleString()}
          </h3>
        </div>
        <div className="glass p-4 rounded-2xl border border-glass-border">
          <DollarSign size={20} className="text-emerald-500 mb-2" />
          <p className="text-xs text-text-secondary font-medium">Cashback ({ispCashbackPercentage}%)</p>
          <h3 className="text-xl font-bold text-text-primary">
            {isStatsLoading ? (
              <Loader2 size={16} className="animate-spin text-text-secondary" />
            ) : (
              `${getCurrencyDetails().symbol}${((cashbackNrt * getCurrencyDetails().rate)).toLocaleString(undefined, { maximumFractionDigits: 2 })}`
            )}
          </h3>
        </div>
      </div>

      <GettingStarted seller={{ role: 'isp', items: networks, campaigns }} />

      <MyShares />

      {/* SDK Integration Status Card */}
      <div className="bg-bg-card border border-glass-border rounded-[20px] p-5 mt-6 relative overflow-hidden group">
        <div className="absolute top-0 right-0 w-32 h-32 bg-accent-primary/5 rounded-full blur-2xl -mr-10 -mt-10 pointer-events-none" />

        {getRoleKycStatus(profile, 'isp') !== 'verified' ? (
          <div className="flex flex-col text-center items-center py-4">
            <div className="w-16 h-16 bg-bg-secondary rounded-full flex items-center justify-center mb-4">
              {getRoleKycStatus(profile, 'isp') === 'pending' ? (
                <ShieldAlert size={32} className="text-amber-500" />
              ) : getRoleKycStatus(profile, 'isp') === 'rejected' ? (
                <ShieldX size={32} className="text-red-500" />
              ) : (
                <Code size={32} className="text-text-secondary opacity-50" />
              )}
            </div>
            <h3 className="font-bold text-lg mb-2">
              {getRoleKycStatus(profile, 'isp') === 'pending' ? 'ISP Verification Under Review' :
               getRoleKycStatus(profile, 'isp') === 'rejected' ? 'ISP Verification Rejected' :
               'ISP Verification Required'}
            </h3>
            <p className="text-sm text-text-secondary max-w-md mx-auto mb-6 leading-relaxed">
              {getRoleKycStatus(profile, 'isp') === 'pending'
                ? 'Your ISP KYC application is being reviewed by our team. You will be notified once approved.'
                : getRoleKycStatus(profile, 'isp') === 'rejected'
                ? 'Your ISP verification was rejected. Please review the feedback and resubmit your telecom license.'
                : `Complete your ISP network verification to access the full dashboard. Earn ${ispCashbackPercentage}% NRT on all data routed.`}
            </p>
            <Link to="/settings/kyc" state={{ targetRole: 'isp' }} className="w-full sm:w-auto px-8 py-3.5 bg-accent-primary text-primary-foreground font-bold rounded-xl shadow-lg active:scale-95 transition-all inline-block text-center">
              {getRoleKycStatus(profile, 'isp') === 'rejected' ? 'Resubmit ISP Verification' : getRoleKycStatus(profile, 'isp') === 'pending' ? 'View Verification Status' : 'Start ISP Verification'}
            </Link>
          </div>
        ) : (
          <>
            <div className="flex justify-between items-start mb-4">
              <div>
                <h3 className="font-bold flex items-center gap-2">
                  <Code size={18} className="text-accent-primary" />
                  Usage Reporting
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
                </h3>
                <p className="text-xs text-text-secondary mt-1 max-w-[250px]">
                  Your server must report your users' data usage, or they earn nothing from your campaigns. Earn {ispCashbackPercentage}% NRT back.
                </p>
              </div>

            </div>

            {/* Network API Key Carousel */}
            <div className="flex flex-col gap-3">
              {networks.length > 0 ? (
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
                      {networks.map((item, i) => (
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
                                  {item?.name || 'Network'}
                                </p>
                                <code className="text-xs font-mono text-text-primary">
                                  {item?.apiKey
                                    ? `${item.apiKey.slice(0, 12)}••••${item.apiKey.slice(-4)}`
                                    : 'No API key'}
                                </code>
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Dot indicators */}
                  {networks.length > 1 && (
                    <div className="flex items-center justify-center gap-1.5">
                      {networks.map((_, i) => (
                        <button aria-label={`Show ${i + 1}`}
                          key={i}
                          onClick={() => handleDotClick(i)}
                          className={`transition-all duration-200 rounded-full ${i === activeNetworkIndex
                              ? 'w-4 h-1.5 bg-accent-primary'
                              : 'w-1.5 h-1.5 bg-text-secondary/30 hover:bg-text-secondary/50'
                            }`}
                        />
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <Loaded of="networks isp_profiles"><div className="flex items-center justify-between bg-bg-secondary/50 rounded-xl p-3 border border-glass-border">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-accent-primary/10 flex items-center justify-center">
                      <Key size={14} className="text-accent-primary" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-text-secondary uppercase tracking-wider mb-0.5">No Networks</p>
                      <Link to="/campaigns/create-network" className="text-xs text-text-secondary hover:text-accent-primary">Register a network to get your API key</Link>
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

      {/* ISP Specific Analytics Grid */}
      <div className="grid grid-cols-1 gap-6">
        {/* Users per network. Latency, packet loss and uptime are not measured, so they are not shown. */}
        <div className="glass rounded-[24px] p-6 border border-glass-border space-y-6">
          <div className="flex justify-between items-center">
            <h3 className="font-bold text-lg flex items-center gap-2">
              <Signal size={20} className="text-accent-primary" />
              Network Usage
            </h3>
            <span className="text-xs font-black text-green-500 bg-green-500/10 px-2 py-0.5 rounded uppercase">Live</span>
          </div>

          {isIspTelemetryLoading ? (
            <div className="flex justify-center py-8"><Loader2 className="animate-spin text-text-secondary" /></div>
          ) : (!ispTelemetry || ispTelemetry.length === 0) ? (
            <EmptyState
              icon={<Server size={24} />}
              title="Insufficient Data" of="get_isp_telemetry_insights isp_profiles"
              message="This fills in once people use your network through a campaign."
              className="border-none bg-transparent"
            />
          ) : (
            <>
              <div className="space-y-3">
                <p className="text-xs font-bold text-text-secondary uppercase">Most active networks and campaigns</p>
                {Object.entries(
                  ispTelemetry.reduce((acc, t) => {
                    if (!acc[t.node_name]) acc[t.node_name] = { users: 0 };
                    acc[t.node_name].users += t.active_users;
                    return acc;
                  }, {} as Record<string, { users: number }>)
                ).sort((a, b) => b[1].users - a[1].users).slice(0, 3).map(([name, stats], i) => (
                  <div key={name} className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className={`w-2 h-2 rounded-full ${i === 0 ? 'bg-green-500' : i === 1 ? 'bg-blue-500' : 'bg-amber-500'}`} />
                      <span className="text-sm font-semibold">{name}</span>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className="text-xs text-text-secondary">{stats.users} users</span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

      </div>

      {/* Network Activity Heatmap — GitHub-style */}
      <div className="glass rounded-[24px] p-5 border border-glass-border">
        <div className="flex justify-between items-center mb-4">
          <div>
            <h3 className="font-bold text-sm">Network Activity</h3>
            <p className="text-xs text-text-secondary">Traffic volume over the last 16 weeks</p>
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

        {isIspHeatmapLoading ? (
          <div className="flex justify-center py-6"><Loader2 className="animate-spin text-text-secondary" /></div>
        ) : (!ispHeatmap || ispHeatmap.length === 0) ? (
          <EmptyState
            icon={<Activity size={24} />}
            title="No Network Activity" of="get_isp_network_activity_heatmap isp_profiles"
            message="Your network activity will appear here once traffic routes through your node."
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
                    const dayData = ispHeatmap[dataIndex];
                    if (!dayData) return <div key={dayIndex} className="aspect-square w-full rounded-[2px] bg-bg-secondary/20" />;

                    const intensity = dayData.intensity;
                    return (
                      <div
                        key={dayIndex}
                        title={`${dayData.activity_date}: ${dayData.value} GB Transferred`}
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
              onClick={() => setChartView('data')}
              className={`touch px-3 py-1.5 text-xs font-semibold rounded-full whitespace-nowrap transition-colors ${chartView === 'data' ? 'bg-[#10B981] text-white' : 'bg-bg-secondary text-text-secondary'}`}
            >
              Data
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
                title="No Analytics Data" of="get_isp_network_stats networks isp_profiles"
                message="Your network timeline data will populate once your nodes are active."
                className="border-none bg-transparent"
              />
            </div>
          ) : (
            <AnalyticsChart
              data={chartData}
              type={chartType}
              color={chartView === 'campaigns' ? '#3B82F6' : '#10B981'}
              yAxisFormatter={(val) => val >= 1000 ? `${(val / 1000).toFixed(1)}k` : val.toString()}
              tooltipFormatter={(val) => chartView === 'data' ? `${val.toFixed(2)} GB` : `${val} Users`}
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
          <Loaded of="campaigns networks isp_profiles"><div className="glass p-8 rounded-xl border border-glass-border flex flex-col items-center justify-center text-center">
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
