import { ModalFrame } from '@/components/ui/Modal';
import { GAME_IDS, gameIdProblem, gameAccountError, gamePlatforms, isGameCategory } from '@/lib/gameIds';
import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Link, useNavigate, useLocation, useParams } from 'react-router-dom';
import {
  Search, Filter, Play, CheckCircle2, Loader2, X,
  Tv, Music, Globe, MapPin, TrendingUp, Info,
  ChevronRight, Wifi, ArrowDownToLine, ArrowUpFromLine, Clock,
  Gamepad2, Link2, ExternalLink, MinusCircle, Star,
  } from 'lucide-react';
import { useCampaigns } from '@/hooks/useCampaigns';
import { Skeleton } from '@/components/ui/skeleton';
import { useToastStore } from '@/stores/useToastStore';
import { useAuthStore } from '@/stores/useAuthStore';
import SpCampaignsView from './SpCampaignsView';
import StoreCampaignsView from './StoreCampaignsView';
import IspCampaignsView from './IspCampaignsView';
import { useClaimRewards } from '@/hooks/useRewardEngine';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import NrtAmount from '@/components/ui/NrtAmount';
import MarqueeText from '@/components/ui/MarqueeText';
import { useLinkedAccounts, LEGACY_PLATFORMS, type LegacyPlatformKey, type LinkedAccount } from '@/hooks/useLinkedAccounts';
import { useOnboardedPlatforms, type OnboardedPlatform } from '@/hooks/useOnboardedPlatforms';
import { Building2 } from 'lucide-react';
import ConnectPartner from '@/components/ConnectPartner';
import { PlatformLogo, PlatformLogoCircle } from '@/components/ui/PlatformLogos';

// No static mock data needed here anymore

import { SERVICE_CATEGORIES } from '@/lib/platformConstants';
const STATUSES = ['All', 'active', 'paused', 'completed'];
const LOCATIONS = ['All', 'Global', 'North America', 'Europe', 'Africa', 'Asia'];

function SignalBars({ strength }: { strength: number }) {
  return (
    <div className="flex items-end gap-[2px] h-4">
      {[1, 2, 3, 4].map(i => (
        <div
          key={i}
          className={`w-[3px] rounded-sm ${i <= strength ? 'bg-accent-primary' : 'bg-bg-secondary'}`}
          style={{ height: `${25 + i * 20}%` }}
        />
      ))}
    </div>
  );
}

export default function Campaigns() {
  usePageTitle('Campaigns');
  const { role, active_role } = useAuthStore();
  const { showToast } = useToastStore();

  const navigate = useNavigate();
  const location = useLocation();
  const { campaignId } = useParams(); // from a notification: show only that campaign
  const queryParams = new URLSearchParams(location.search);
  const initialTab = (queryParams.get('tab') as 'all' | 'joined') || 'all';

  // 1. ALL HOOKS MUST BE AT THE TOP
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<'all' | 'joined'>(initialTab);
  
  // Sync tab state when URL changes
  useEffect(() => {
    const tab = queryParams.get('tab') as 'all' | 'joined';
    if (tab && tab !== activeTab) {
      setActiveTab(tab);
    }
  }, [location.search]);

  const [showFilters, setShowFilters] = useState(false);
  const [filterSearch, setFilterSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState('All');
  const [filterStatus, setFilterStatus] = useState('All');
  const [filterRewardMin, setFilterRewardMin] = useState<number | null>(null);
  const [filterRewardMax, setFilterRewardMax] = useState<number | null>(null);
  const [filterLocation, setFilterLocation] = useState('All');
  const [consoleModal, setConsoleModal] = useState<{ show: boolean; platform: string; campaignTitle: string } | null>(null);

  // Join / earning state
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [leavingId, setLeavingId] = useState<string | null>(null);
  const [earningCampaign, setEarningCampaign] = useState<any | null>(null);

  // Data fetching
  const { activeCampaigns, userEnrollments, isLoading, joinCampaign, isJoining, leaveCampaign, isLeaving } = useCampaigns();
  const { claimRewards, isClaiming } = useClaimRewards();

  // Dynamic Platform Connect logic
  const { linkedAccounts, linkedPlatforms, linkAccount, isLinking, isLoading: isLoadingLinked } = useLinkedAccounts();
  const { platforms: onboardedPlatforms, isLoading: isLoadingPlatforms } = useOnboardedPlatforms();
  
  const [showConnectPrompt, setShowConnectPrompt] = useState(false);
  const [pendingConnectCampaignId, setPendingConnectCampaignId] = useState<string | null>(null);
  
  const [connectStep, setConnectStep] = useState<'platform' | 'username'>('platform');
  const [supportedPlatforms, setSupportedPlatforms] = useState<{ id: LegacyPlatformKey; name: string }[]>([]);
  const [selectedPlatform, setSelectedPlatform] = useState<{ id: LegacyPlatformKey; name: string } | null>(null);
  const [connectUsernameInput, setConnectUsernameInput] = useState('');

  const { data: recentActivity } = useQuery({
    queryKey: ['recent_activity_campaigns', useAuthStore.getState().user?.id],
    queryFn: async () => {
      const user = useAuthStore.getState().user;
      if (!user) return [];
      const { data } = await supabase
        .from('device_data_sessions')
        .select('campaign_id, session_end, duration_seconds')
        .order('session_end', { ascending: false })
        .limit(20);
      return data || [];
    },
    refetchInterval: 5 * 60_000, // changes arrive live
  });

  // Aggregated duration per campaign for the user's devices
  const { data: campaignDurations } = useQuery({
    queryKey: ['campaign_durations', useAuthStore.getState().user?.id],
    queryFn: async () => {
      const user = useAuthStore.getState().user;
      if (!user) return {};
      // Get user's device IDs
      const { data: devices } = await supabase
        .from('devices')
        .select('id')
        .eq('user_id', user.id);
      const deviceIds = devices?.map((d: any) => d.id) || [];
      if (deviceIds.length === 0) return {};
      // Sum duration_seconds per campaign across all user devices
      const { data: sessions } = await supabase
        .from('device_data_sessions')
        .select('campaign_id, duration_seconds')
        .in('device_id', deviceIds);
      const map: Record<string, number> = {};
      for (const s of (sessions || [])) {
        map[s.campaign_id] = (map[s.campaign_id] || 0) + (s.duration_seconds || 0);
      }
      return map;
    },
    staleTime: 30000,
  });

  // 2. CONDITIONAL RENDERING AFTER HOOKS
  if (active_role === 'store') {
    return <StoreCampaignsView />;
  }
  
  if (active_role === 'sp' || role === 'sp') {
    return <SpCampaignsView />;
  }

  if (role === 'isp') {
    return <IspCampaignsView />;
  }

  const joinedCampaignIds = new Set(userEnrollments?.map((en: any) => en.campaign_id) || []);

  const campaignsList = (activeCampaigns || []).map(camp => ({
    ...camp,
    joined: joinedCampaignIds.has(camp.id)
  }));

  const rates = (activeCampaigns || []).map(c => c.reward_rate_per_gb || 0);
  const globalMin = rates.length > 0 ? Math.min(...rates) : 0;
  const globalMax = rates.length > 0 ? Math.max(...rates) : 10;

  const currentMin = filterRewardMin !== null ? filterRewardMin : globalMin;
  const currentMax = filterRewardMax !== null ? filterRewardMax : globalMax;

  const hasActiveFilters =
    filterCategory !== 'All' || filterStatus !== 'All' || filterLocation !== 'All' ||
    filterRewardMin !== null || filterRewardMax !== null;

  const filtered = campaignId ? campaignsList.filter(c => c.id === campaignId) : campaignsList
    .filter(c => activeTab === 'joined' ? c.joined : !c.joined)
    .filter(c => {
      const q = (filterSearch || searchQuery).toLowerCase();
      if (q && !c.title.toLowerCase().includes(q) && !c.target_app.toLowerCase().includes(q)) return false;
      if (filterCategory !== 'All') {
        if (c.category?.toLowerCase().trim() !== filterCategory.toLowerCase().trim()) return false;
      }
      if (filterStatus !== 'All' && c.status !== filterStatus) return false;
      if (filterRewardMin !== null && c.reward_rate_per_gb < filterRewardMin) return false;
      if (filterRewardMax !== null && c.reward_rate_per_gb > filterRewardMax) return false;
      return true;
    })
    .sort((a, b) => {
      if (activeTab === 'joined') {
        const enA = userEnrollments?.find((e: any) => e.campaign_id === a.id);
        const enB = userEnrollments?.find((e: any) => e.campaign_id === b.id);
        const dateA = enA?.created_at || a.created_at || 0;
        const dateB = enB?.created_at || b.created_at || 0;
        return new Date(dateB).getTime() - new Date(dateA).getTime();
      }
      
      // Sort featured campaigns first
      if (a.is_featured !== b.is_featured) {
        return a.is_featured ? -1 : 1;
      }
      
      return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
    });

  const handleJoin = async (camp: any) => {
    // Only a game needs an ID, so its maker can tell who played. Everything else is measured while people use it as usual.
    if (isGameCategory(camp.category) && !isLoadingLinked) {
      const platforms = gamePlatforms(camp).map(id => ({ id: id as LegacyPlatformKey, name: LEGACY_PLATFORMS[id].label }));

      setPendingConnectCampaignId(camp.id);
      setSupportedPlatforms(platforms);
      setSelectedPlatform(null);
      setConnectUsernameInput('');
      setConnectStep('platform');
      setShowConnectPrompt(true);
      return;
    }

    setJoiningId(camp.id);
    try {
      await joinCampaign(camp.id);
      showToast('Joined! Use it as you normally do to earn NRT.', 'success');
    } catch (err: any) {
      if (err.message?.includes('unique_violation') || err.code === '23505') {
        showToast('You are already in this campaign!', 'success');
      } else {
        showToast(err.message || 'Failed to join campaign', 'danger');
      }
    } finally {
      setJoiningId(null);
    }
  };

  const handleLeave = async (id: string) => {
    setLeavingId(id);
    try {
      await leaveCampaign(id);
      showToast('Unjoined campaign successfully.', 'success');
    } catch (err: any) {
      showToast(err.message || 'Failed to unjoin campaign', 'danger');
    } finally {
      setLeavingId(null);
    }
  };

  const handleJoinFinal = async (campaignId: string) => {
    setJoiningId(campaignId);
    try {
      await joinCampaign(campaignId);
      showToast('Joined! Use it as you normally do to earn NRT.', 'success');
      closeConnectPrompt();
    } catch (err: any) {
      if (err.message?.includes('unique_violation') || err.code === '23505') {
        showToast('You are already in this campaign!', 'success');
        closeConnectPrompt();
      } else {
        showToast(err.message || 'Failed to join', 'danger');
      }
    } finally {
      setJoiningId(null);
    }
  };

  const handlePlatformSelect = async (platform: { id: LegacyPlatformKey; name: string }) => {
    setSelectedPlatform(platform);
    
    if (linkedAccounts.some(a => a.platform === platform.id)) return;

    // Not linked at all, prompt for username
    setConnectStep('username');
  };

  // The username is what the user tells us. It is not proof that the account is theirs.
  const handleLinkStep = async () => {
    if (!connectUsernameInput.trim() || !pendingConnectCampaignId || !selectedPlatform) return;
    try {
      await linkAccount({
        platform: selectedPlatform.id,
        username: connectUsernameInput,
        displayName: selectedPlatform.name
      });
      showToast(`${selectedPlatform.name} account added.`, 'success');
      setConnectStep('platform');
      setSelectedPlatform(null);
      setConnectUsernameInput('');
    } catch (err: any) {
      showToast(gameAccountError(err), 'danger');
    }
  };

  const closeConnectPrompt = () => {
    setShowConnectPrompt(false);
    setPendingConnectCampaignId(null);
    setSupportedPlatforms([]);
    setSelectedPlatform(null);
    setConnectUsernameInput('');
    setConnectStep('platform');
  };

  const handleClaim = async () => {
    try {
      const res = await claimRewards();
      if (res?.success) {
        showToast(`Successfully claimed ${Number(res.net_amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 6 })} NRT!`, 'success');
        setEarningCampaign(null);
      } else {
        showToast(res?.message || 'Failed to claim rewards', 'warning');
      }
    } catch (err: any) {
      showToast(err.message || 'Claim failed', 'danger');
    }
  };

  const clearFilters = () => {
    setFilterCategory('All');
    setFilterStatus('All');
    setFilterLocation('All');
    setFilterRewardMin(0);
    setFilterRewardMax(10);
    setFilterSearch('');
  };

  return (
    <motion.div
      className="space-y-5 pb-24 p-4 pt-8"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
    >
      {/* Header */}
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold tracking-tight">Campaigns</h1>
        <button
          onClick={() => setShowFilters(true)}
          className={`flex items-center gap-1.5 px-3 py-2 glass rounded-full border transition-colors ${hasActiveFilters
            ? 'border-accent-primary text-accent-primary'
            : 'border-glass-border text-text-secondary'
            }`}
        >
          <Filter size={16} />
          <span className="text-xs font-semibold">Filter</span>
          {hasActiveFilters && <span className="w-2 h-2 rounded-full bg-accent-primary" />}
        </button>
      </div>

      {campaignId ? (
        <Link to="/campaigns" className="inline-flex items-center min-h-11 text-sm font-bold text-accent-primary hover:underline">Show all campaigns</Link>
      ) : <>
      {/* Search bar */}
      <div className="relative glass rounded-xl border border-glass-border flex items-center px-4 py-2.5">
        <Search size={16} className="text-text-secondary mr-2 shrink-0" />
        <input
          type="text"
          placeholder="Search campaigns..."
          value={searchQuery}
          onChange={e => setSearchQuery(e.target.value)}
          className="bg-transparent border-none outline-none text-sm text-text-primary w-full placeholder:text-text-secondary"
        />
      </div>

      {/* Tabs */}
      <div className="flex bg-bg-secondary p-1 rounded-lg">
        {(['all', 'joined'] as const).map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`flex-1 py-1.5 text-sm font-medium rounded-md transition-all ${activeTab === tab ? 'bg-bg-primary text-text-primary shadow-sm' : 'text-text-secondary'
              }`}
          >
            {tab === 'all' ? 'Available' : 'Joined'}
          </button>
        ))}
      </div>

      </>}

      {/* Campaign List */}
      <div className="space-y-4">
        {isLoading
          ? [1, 2, 3].map(i => <Skeleton key={i} className="h-32 w-full rounded-xl" />)
          : (
            <AnimatePresence>
              {filtered.map(campaign => {
                const isThisJoining = joiningId === campaign.id;
                const budgetPct = (campaign.budget_spent / campaign.total_budget) * 100;

                const platformButtons = [
                  { platform: 'steam', url: campaign.steam_url, label: 'Steam' },
                  { platform: 'playstation', url: campaign.playstation_url, label: 'PlayStation' },
                  { platform: 'xbox', url: campaign.xbox_url, label: 'Xbox' },
                  { platform: 'oculus_vr', url: campaign.oculus_url, label: 'Oculus' },
                  { platform: 'nintendo_switch', url: campaign.nintendo_url, label: 'Nintendo Switch' },
                  { platform: 'android', url: campaign.android_url, label: 'Android' },
                  { platform: 'ios', url: campaign.ios_url, label: 'iOS' },
                  { platform: 'web', url: campaign.web_url, label: 'Web' }
                ].filter(p => !!p.url);

                return (
                  <motion.div
                    layout
                    key={campaign.id}
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    className="glass p-4 rounded-xl border border-glass-border flex flex-col gap-3 relative overflow-hidden"
                  >
                    <div className="flex gap-4">
                      <div className="relative">
                        <div className="w-12 h-12 rounded-xl bg-bg-secondary flex items-center justify-center text-xl font-bold shadow-inner uppercase overflow-hidden border border-glass-border">
                          {campaign.logo_url ? (
                            <img src={campaign.logo_url} alt={campaign.title} className="w-full h-full object-cover" />
                          ) : (
                            campaign.title[0]
                          )}
                        </div>
                        {/* Creator Overlay Logo */}
                        {campaign.creator_logo && campaign.creator_logo !== campaign.logo_url && (
                          <div className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full border-2 border-bg-primary overflow-hidden bg-bg-secondary shadow-sm">
                            <img src={campaign.creator_logo} className="w-full h-full object-cover" />
                          </div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex justify-between items-start gap-2">
                          <div className="min-w-0 flex-1">
                            <h3 className="font-bold text-text-primary text-base flex items-center gap-2 min-w-0">
                              {campaign.is_featured && (
                                <div className="flex items-center gap-1 bg-amber-400/20 text-amber-500 px-1.5 py-0.5 rounded text-[8px] font-black uppercase tracking-wider shrink-0 border border-amber-400/30">
                                  <Star size={10} className="fill-amber-500" />
                                  <span>Featured</span>
                                </div>
                              )}
                              <MarqueeText text={campaign.title} className="flex-1" />
                              {campaign.joined && recentActivity?.some((s: any) => s.campaign_id === campaign.id && (new Date().getTime() - new Date(s.session_end).getTime() < 5 * 60 * 1000)) && (
                                <span className="relative flex h-2 w-2 shrink-0">
                                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                                  <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>
                                </span>
                              )}
                            </h3>
                            <div className="text-xs text-text-secondary font-medium flex items-center gap-1 min-w-0 mt-0.5">
                              <MarqueeText text={campaign.creator_name} className="max-w-[120px] inline-block text-text-secondary" />
                              <span className="shrink-0">•</span>
                              <span className="text-accent-primary shrink-0">{campaign.category || 'General'}</span>
                            </div>
                          </div>
                          <div className="flex flex-col items-end shrink-0">
                            <span className="text-sm font-black text-accent-primary leading-none">{campaign.reward_rate_per_gb}</span>
                            <span className="text-[8px] font-bold text-text-secondary uppercase tracking-tighter">NRT / GB</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Budget bar */}
                    <div className="w-full bg-bg-secondary rounded-full h-1.5 overflow-hidden">
                      <motion.div
                        className="h-full bg-accent-primary rounded-full"
                        initial={{ width: 0 }}
                        animate={{ width: `${budgetPct}%` }}
                        transition={{ duration: 0.8, ease: 'easeOut' }}
                      />
                    </div>

                    {/* CTA */}
                    {campaign.joined ? (
                      <div className="flex flex-col gap-2.5">
                        {/* Instruction message */}
                        <div className="flex items-start gap-2 bg-accent-primary/5 border border-accent-primary/20 rounded-lg px-3 py-2.5">
                          <Info size={14} className="text-accent-primary mt-0.5 shrink-0" />
                          <p className="text-xs text-text-secondary leading-relaxed">
                            {campaign.network_id ? (
                              <>
                                Use <span className="font-semibold text-accent-primary">{campaign.target_app}</span> network to access all registered service to start earning NRT
                              </>
                            ) : (
                              <>
                                Open <span className="font-semibold text-accent-primary">{campaign.target_app}</span> and use the service to start earning NRT based on your data consumption.
                              </>
                            )}
                          </p>
                        </div>
                        {/* Action buttons */}
                        <div className="flex flex-col gap-2.5 w-full border-t border-glass-border/50 pt-3">
                          {/* Launch row */}
                          {platformButtons.length > 0 && (
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-[10px] font-black text-text-secondary uppercase tracking-wider">Launch:</span>
                              <div className="flex items-center gap-1.5 flex-wrap">
                                {platformButtons.map(p => {
                                  const isWeb = p.platform === 'web';
                                  const brandColor = isWeb ? 'var(--accent-primary)' : (LEGACY_PLATFORMS[p.platform]?.color || '#a2aaad');
                                  return (
                                    <motion.button
                                      key={p.platform}
                                      whileHover={{ scale: 1.1 }}
                                      whileTap={{ scale: 0.9 }}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        if (['playstation', 'xbox', 'nintendo_switch', 'oculus_vr'].includes(p.platform)) {
                                          setConsoleModal({ show: true, platform: p.label, campaignTitle: campaign.title });
                                        } else if (p.platform === 'android') {
                                          if (/android/i.test(navigator.userAgent) && campaign.android_package_name) {
                                            window.location.href = `intent://#Intent;package=${campaign.android_package_name};scheme=https;end;`;
                                            setTimeout(() => { if (p.url) window.open(p.url, '_blank', 'noopener,noreferrer'); }, 2000);
                                          } else if (p.url) {
                                            window.open(p.url, '_blank', 'noopener,noreferrer');
                                          }
                                        } else if (p.url) {
                                          window.open(p.url, '_blank', 'noopener,noreferrer');
                                        }
                                      }}
                                      title={`Launch on ${p.label}`}
                                      className="w-8 h-8 rounded-full flex items-center justify-center text-white shadow-sm hover:shadow-md transition-shadow relative overflow-hidden group"
                                      style={{ backgroundColor: brandColor }}
                                    >
                                      {isWeb ? (
                                        <Globe size={14} />
                                      ) : (
                                        <PlatformLogo platform={p.platform as GamingPlatform} size={14} />
                                      )}
                                    </motion.button>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                          <ConnectPartner campaignId={campaign.id} />
                          {/* View Earnings + Unjoin row */}
                          <div className="flex items-center gap-2">
                            <motion.button
                              whileTap={{ scale: 0.98 }}
                              onClick={() => setEarningCampaign(campaign)}
                              className="flex-1 flex items-center justify-center gap-1.5 bg-accent-primary/10 text-accent-primary py-2 px-3 rounded-lg text-xs font-bold border border-accent-primary/20 hover:bg-accent-primary/20 transition-colors"
                            >
                              <TrendingUp size={14} />
                              View Earnings
                              <ChevronRight size={12} />
                            </motion.button>
                            <motion.button
                              whileTap={{ scale: 0.98 }}
                              onClick={(e) => { e.stopPropagation(); handleLeave(campaign.id); }}
                              disabled={leavingId !== null}
                              className="flex-none p-2 bg-red-500/10 text-red-500 rounded-lg border border-red-500/20 hover:bg-red-500/20 transition-colors disabled:opacity-50 flex items-center justify-center"
                              title="Leave Campaign"
                            >
                              {leavingId === campaign.id ? (
                                <Loader2 size={14} className="animate-spin" />
                              ) : (
                                <MinusCircle size={14} />
                              )}
                            </motion.button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <button
                        onClick={() => handleJoin(campaign)}
                        disabled={isJoining || isThisJoining}
                        className="flex items-center justify-center gap-2 bg-accent-primary text-primary-foreground py-2.5 rounded-lg text-sm font-semibold shadow-lg shadow-accent-primary/20 active:scale-[0.98] transition-transform disabled:opacity-70"
                      >
                        <span key={isThisJoining ? 'joining' : 'idle'} className="flex items-center gap-2">
                          {isThisJoining
                            ? <><Loader2 size={16} className="animate-spin" /> Joining...</>
                            : <><Play size={16} /> Join Campaign</>
                          }
                        </span>
                      </button>
                    )}
                  </motion.div>
                );
              })}
            </AnimatePresence>
          )
        }

        {!isLoading && filtered.length === 0 && (
          <div className="text-center text-text-secondary py-10">
            {campaignId ? 'This campaign has ended.' : 'No campaigns found.'}
          </div>
        )}
      </div>

      {/* ── Filter Bottom Sheet ──────────────────────────────────────────── */}
      <AnimatePresence>
        {showFilters && (
          <ModalFrame onClose={() => setShowFilters(false)} position="bottom" className="w-full max-w-md glass rounded-t-[24px] p-5 border-t border-glass-border space-y-5 max-h-[85vh] overflow-y-auto">
              {/* Sheet header */}
              <div className="flex justify-between items-center">
                <h3 className="font-bold text-lg">Filters</h3>
                <button aria-label="Close" onClick={() => setShowFilters(false)} className="p-1.5 bg-bg-secondary rounded-full">
                  <X size={16} />
                </button>
              </div>

              {/* Search */}
              <div>
                <p className="text-sm font-medium text-text-secondary mb-2">Search</p>
                <div className="relative glass rounded-xl border border-glass-border flex items-center px-3 py-2">
                  <Search size={14} className="text-text-secondary mr-2 shrink-0" />
                  <input
                    type="text"
                    placeholder="Campaign or service name..."
                    value={filterSearch}
                    onChange={e => setFilterSearch(e.target.value)}
                    className="bg-transparent border-none outline-none text-sm text-text-primary w-full placeholder:text-text-secondary"
                  />
                </div>
              </div>

              {/* Service Category */}
              <div>
                <p className="text-sm font-medium text-text-secondary mb-2">Service Category</p>
                <div className="flex flex-wrap gap-2">
                  {SERVICE_CATEGORIES.map(cat => (
                    <button
                      key={cat}
                      onClick={() => setFilterCategory(cat)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${filterCategory === cat
                        ? 'bg-accent-primary/20 border-accent-primary text-accent-primary'
                        : 'bg-bg-secondary border-glass-border text-text-secondary'
                        }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              {/* Status */}
              <div>
                <p className="text-sm font-medium text-text-secondary mb-2">Status</p>
                <div className="flex flex-wrap gap-2">
                  {STATUSES.map(st => (
                    <button
                      key={st}
                      onClick={() => setFilterStatus(st)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg border capitalize transition-colors ${filterStatus === st
                        ? 'bg-accent-primary/20 border-accent-primary text-accent-primary'
                        : 'bg-bg-secondary border-glass-border text-text-secondary'
                        }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              {/* Reward Range */}
              <div>
                <div className="flex justify-between items-center mb-6">
                  <p className="text-sm font-medium text-text-secondary">Reward Range</p>
                  <span className="text-xs text-accent-primary font-bold">
                    {currentMin.toFixed(2)} – <NrtAmount value={currentMax} />/GB
                  </span>
                </div>
                <div className="relative h-2 mx-2">
                  {/* Track Background */}
                  <div className="absolute inset-0 bg-bg-secondary rounded-full overflow-hidden">
                    <div
                      className="absolute h-full bg-accent-primary transition-all duration-75"
                      style={{
                        left: `${((currentMin - globalMin) / (globalMax - globalMin || 1)) * 100}%`,
                        right: `${100 - ((currentMax - globalMin) / (globalMax - globalMin || 1)) * 100}%`
                      }}
                    />
                  </div>

                  {/* Min Thumb */}
                  <input
                    type="range"
                    min={globalMin}
                    max={globalMax}
                    step={0.01}
                    value={currentMin}
                    onChange={e => setFilterRewardMin(Math.min(Number(e.target.value), currentMax - 0.01))}
                    className="absolute inset-0 w-full -top-1 appearance-none bg-transparent pointer-events-none [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:border-[3px] [&::-webkit-slider-thumb]:border-accent-primary [&::-webkit-slider-thumb]:shadow-md z-20"
                  />

                  {/* Max Thumb */}
                  <input
                    type="range"
                    min={globalMin}
                    max={globalMax}
                    step={0.01}
                    value={currentMax}
                    onChange={e => setFilterRewardMax(Math.max(Number(e.target.value), currentMin + 0.01))}
                    className="absolute inset-0 w-full -top-1 appearance-none bg-transparent pointer-events-none [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:border-[3px] [&::-webkit-slider-thumb]:border-accent-primary [&::-webkit-slider-thumb]:shadow-md z-30"
                  />
                </div>
                <div className="flex justify-between items-center mt-3 text-[10px] text-text-secondary">
                  <span>Min: {globalMin.toFixed(2)}</span>
                  <span>Max: {globalMax.toFixed(2)}</span>
                </div>
              </div>

              {/* Location */}
              <div>
                <p className="text-sm font-medium text-text-secondary mb-2 flex items-center gap-1.5">
                  <MapPin size={13} /> Location
                </p>
                <div className="flex flex-wrap gap-2">
                  {LOCATIONS.map(loc => (
                    <button
                      key={loc}
                      onClick={() => setFilterLocation(loc)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${filterLocation === loc
                        ? 'bg-accent-primary/20 border-accent-primary text-accent-primary'
                        : 'bg-bg-secondary border-glass-border text-text-secondary'
                        }`}
                    >
                      {loc}
                    </button>
                  ))}
                </div>
              </div>

              {/* Actions */}
              <div className="flex gap-3 pt-1">
                <button
                  onClick={clearFilters}
                  className="flex-1 py-3 rounded-xl bg-bg-secondary text-text-primary font-semibold border border-glass-border"
                >
                  Clear All
                </button>
                <button
                  onClick={() => setShowFilters(false)}
                  className="flex-1 py-3 rounded-xl bg-accent-primary text-primary-foreground font-semibold shadow-lg shadow-accent-primary/20"
                >
                  Apply
                </button>
              </div>
            </ModalFrame>
        )}
      </AnimatePresence>

      {/* ── Earnings Detail Sheet ────────────────────────────────────────── */}
      <AnimatePresence>
        {earningCampaign && (() => {
          const enrollment = userEnrollments?.find((e: any) => e.campaign_id === earningCampaign.id);
          const totalData = enrollment?.data_consumed_gb || 0;
          const nrtEarned = enrollment?.nrt_earned || 0;

          const durationSecs = campaignDurations?.[earningCampaign.id] || 0;
          const durationFormatted = durationSecs >= 3600
            ? `${(durationSecs / 3600).toFixed(1)} hrs`
            : durationSecs >= 60
              ? `${Math.floor(durationSecs / 60)} min ${durationSecs % 60}s`
              : `${durationSecs}s`;

          return (
            <ModalFrame onClose={() => setEarningCampaign(null)} position="bottom" className="w-full max-w-md glass rounded-t-[24px] border-t border-glass-border overflow-y-auto max-h-[90vh] flex flex-col">
                {/* Scrollable body */}
                <div className="p-5 space-y-5 flex-1 overflow-y-auto">

                  {/* Header */}
                  <div className="flex justify-between items-center">
                    <h3 className="font-bold text-lg">Earnings Detail</h3>
                    <button aria-label="Close" onClick={() => setEarningCampaign(null)} className="p-1.5 bg-bg-secondary rounded-full">
                      <X size={16} />
                    </button>
                  </div>

                  {/* App card */}
                  <div className="glass rounded-xl border border-glass-border p-4 space-y-4">
                    {/* App identity */}
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-xl flex items-center justify-center bg-bg-secondary text-accent-primary font-bold text-xl uppercase overflow-hidden border border-glass-border">
                        {earningCampaign.logo_url ? (
                          <img src={earningCampaign.logo_url} alt="" className="w-full h-full object-cover" />
                        ) : (
                          earningCampaign.target_app?.[0] || '?'
                        )}
                      </div>
                      <div>
                        <h4 className="font-bold text-text-primary">{earningCampaign.target_app}</h4>
                        <p className="text-xs text-text-secondary flex items-center gap-1">
                          <Globe size={10} className="text-accent-primary" />
                          {earningCampaign.category || 'General'}
                        </p>
                      </div>
                      <span className="ml-auto text-[10px] font-bold uppercase px-2 py-0.5 rounded-md bg-green-500/10 text-green-400 flex items-center gap-1.5">
                        {recentActivity?.some((s: any) => s.campaign_id === earningCampaign.id && (new Date().getTime() - new Date(s.session_end).getTime() < 5 * 60 * 1000)) && (
                          <span className="relative flex h-1.5 w-1.5">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-green-500"></span>
                          </span>
                        )}
                        active
                      </span>
                    </div>

                    <p className="text-xs text-text-secondary leading-relaxed">
                      You are earning rewards by using {earningCampaign.target_app}. Just use it as you normally do: downloads, updates and backups don't count.
                    </p>

                    {/* ISP + Signal */}
                    <div className="flex items-center justify-between text-xs text-text-secondary">
                      <div className="flex items-center gap-2">
                        <Wifi size={12} className="text-accent-primary" />
                        <span>Tracking Active</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span>Signal</span>
                        <SignalBars strength={4} />
                      </div>
                    </div>

                    {/* Locations List */}
                    {earningCampaign.target_locations && earningCampaign.target_locations.length > 0 && (
                      <div className="pt-2 border-t border-glass-border/50">
                        <p className="text-[10px] font-bold text-text-secondary uppercase tracking-wider mb-2 flex items-center gap-1">
                          <MapPin size={10} /> Target Regions
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {earningCampaign.target_locations.map((loc: any, idx: number) => (
                            <div key={idx} className="px-2 py-1 bg-bg-secondary rounded-md text-[10px] font-medium text-text-primary border border-glass-border">
                              {loc.name?.split(',')[0]} <span className="text-accent-primary">({loc.radiusKm}km)</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Data breakdown */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-xs text-text-secondary">
                        <ArrowDownToLine size={12} className="text-accent-primary" />
                        <span>Total Data Tracked: <span className="text-text-primary font-semibold">{totalData.toFixed(6)} GB</span></span>
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-text-secondary">
                        <Clock size={12} className="text-accent-primary" />
                        <span>Duration: <span className="text-text-primary font-semibold">{durationFormatted}</span></span>
                      </div>
                    </div>

                    {/* Totals */}
                    <div className="flex items-center justify-between pt-2 border-t border-glass-border/50">
                      <div>
                        <p className="text-[10px] text-text-secondary uppercase tracking-wider">Total Data</p>
                        <p className="font-bold text-text-primary">{totalData.toFixed(6)} GB</p>
                      </div>
                      <div className="text-right">
                        <p className="text-[10px] text-text-secondary uppercase tracking-wider">NRT Earned</p>
                        <p className="font-bold text-accent-primary"><NrtAmount value={nrtEarned} /></p>
                      </div>
                      <div className="text-right">
                        <p className="text-[10px] text-text-secondary uppercase tracking-wider">Rate</p>
                        <p className="font-bold text-text-primary">{earningCampaign.reward_rate_per_gb} NRT/GB</p>
                      </div>
                    </div>
                  </div>

                </div>{/* end scrollable body */}

                {/* Pinned bottom actions — always visible */}
                <div className="flex gap-3 px-5 pt-4 pb-10 border-t border-glass-border/50">
                  <button
                    onClick={() => setEarningCampaign(null)}
                    className="flex-1 py-3 rounded-xl bg-bg-secondary text-text-primary font-semibold border border-glass-border"
                  >
                    Close
                  </button>
                  <button
                    onClick={handleClaim}
                    disabled={isClaiming || (enrollment?.unclaimed_nrt || 0) <= 0}
                    className="flex-1 py-3 rounded-xl bg-accent-primary text-primary-foreground font-semibold shadow-lg shadow-accent-primary/20 flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {isClaiming ? (
                      <Loader2 size={16} className="animate-spin" />
                    ) : (
                      <CheckCircle2 size={16} />
                    )}
                    Claim Rewards
                  </button>
                </div>
              </ModalFrame>
          );
        })()}
      </AnimatePresence>

      {/* ── Connect Account Prompt ───────────────────────── */}
      <AnimatePresence>
        {showConnectPrompt && (
          <ModalFrame onClose={() => connectStep === 'platform' && closeConnectPrompt()} position="center" className="w-full max-w-sm bg-bg-primary rounded-[24px] overflow-x-hidden overflow-y-auto shadow-2xl border border-glass-border max-h-[92dvh]">
              {/* Header */}
              <div className="px-4 py-4 flex items-center justify-between">
                <h3 className="font-bold text-lg">Connect Account</h3>
                <button aria-label="Close" onClick={closeConnectPrompt} className="p-1.5 bg-bg-secondary rounded-full"><X size={16} /></button>
              </div>

              <div className="p-6">
                <AnimatePresence mode="wait">
                  {/* ── Step 0: Platform Selection ── */}
                  {connectStep === 'platform' && (
                    <motion.div key="platform" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }} className="space-y-5">
                      <div className="flex items-start gap-3 bg-accent-primary/5 border border-accent-primary/20 rounded-xl px-4 py-3">
                        <Gamepad2 size={20} className="text-accent-primary mt-0.5 shrink-0" />
                        <div>
                          <p className="text-sm font-semibold text-text-primary">Where do you play?</p>
                          <p className="text-xs text-text-secondary mt-0.5 leading-relaxed">
                            Add your username on at least one platform. You can add more than one.
                          </p>
                        </div>
                      </div>

                      <div className="space-y-3 mt-4 max-h-[300px] overflow-y-auto pr-2 pb-2">
                        {supportedPlatforms.map((plat) => {
                          const isLinked = linkedAccounts.some(a => a.platform === plat.id);
                          return (
                            <button
                              key={plat.id}
                              onClick={() => !isLinked && handlePlatformSelect(plat)}
                              className={`w-full flex items-center gap-4 p-4 rounded-xl border transition-all text-left group ${
                                isLinked 
                                  ? 'bg-green-500/5 border-green-500/30 opacity-90 cursor-default' 
                                  : 'border-glass-border glass hover:bg-glass-bg'
                              }`}
                            >
                              <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 border border-glass-border/50 shadow-sm ${!isLinked && 'group-hover:scale-105 transition-transform bg-bg-primary'}`}>
                                <PlatformLogoCircle platform={plat.id} size={24} iconSize={12} />
                              </div>
                              <div className="flex-1">
                                <p className="font-bold text-base text-text-primary">{plat.name}</p>
                                {isLinked && <p className="text-[10px] text-green-500 font-bold uppercase">Connected</p>}
                              </div>
                              {isLinked ? (
                                <CheckCircle2 size={18} className="text-green-500" />
                              ) : (
                                <ChevronRight size={18} className="text-text-secondary group-hover:text-accent-primary transition-colors" />
                              )}
                            </button>
                          );
                        })}
                      </div>

                      <div className="pt-2 border-t border-glass-border/50">
                        {(() => {
                          const hasLinkedPlatform = supportedPlatforms.some(p => linkedAccounts.some(a => a.platform === p.id));
                          return (
                            <button
                              onClick={() => handleJoinFinal(pendingConnectCampaignId!)}
                              disabled={!hasLinkedPlatform}
                              className="w-full py-3.5 bg-accent-primary text-primary-foreground font-bold rounded-xl shadow-lg shadow-accent-primary/20 flex items-center justify-center gap-2 disabled:opacity-50 disabled:grayscale transition-all"
                            >
                              Proceed to Join Campaign
                            </button>
                          );
                        })()}
                      </div>
                    </motion.div>
                  )}

                  {/* ── Step 1: Username ── */}
                  {connectStep === 'username' && selectedPlatform && (
                    <motion.div key="username" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20 }} className="space-y-5">
                      <div className="flex items-start gap-3 bg-accent-primary/5 border border-accent-primary/20 rounded-xl px-4 py-3">
                        <Link2 size={20} className="text-accent-primary mt-0.5 shrink-0" />
                        <div>
                          <p className="text-sm font-semibold text-text-primary">Action Required</p>
                          <p className="text-xs text-text-secondary mt-0.5 leading-relaxed">
                            The game reports play under this ID, so it must be yours. We will never ask for your password.
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-4 p-4 bg-bg-secondary border border-glass-border rounded-xl">
                        <div className="w-12 h-12 rounded-full border border-glass-border shrink-0 flex items-center justify-center bg-bg-primary">
                          <PlatformLogoCircle platform={selectedPlatform.id} size={28} iconSize={14} />
                        </div>
                        <div>
                          <p className="font-bold text-base">{selectedPlatform.name}</p>
                          <p className="text-xs text-text-secondary">Gaming Platform</p>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <label className="text-[10px] font-black text-text-secondary uppercase tracking-wider">{GAME_IDS[selectedPlatform.id]?.label}</label>
                        <input
                          type="text"
                          value={connectUsernameInput}
                          onChange={e => setConnectUsernameInput(e.target.value)}
                          placeholder={GAME_IDS[selectedPlatform.id]?.example}
                          className="w-full bg-bg-secondary border border-glass-border rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-accent-primary transition-colors"
                          autoFocus
                        />
                        <p className={`text-xs ${gameIdProblem(selectedPlatform.id, connectUsernameInput) ? 'text-red-500' : 'text-text-secondary'}`}>{GAME_IDS[selectedPlatform.id]?.help}</p>
                      </div>

                      <button
                        onClick={handleLinkStep}
                        disabled={isLinking || !connectUsernameInput.trim() || !!gameIdProblem(selectedPlatform.id, connectUsernameInput)}
                        className="w-full py-3.5 bg-accent-primary text-primary-foreground font-bold rounded-xl shadow-lg shadow-accent-primary/20 flex items-center justify-center gap-2 disabled:opacity-50 active:scale-[0.98] transition-transform"
                      >
                        {isLinking ? <><Loader2 size={16} className="animate-spin" /> Linking...</> : <><Link2 size={16} /> Add Account</>}
                      </button>
                    </motion.div>
                  )}

                </AnimatePresence>
              </div>
            </ModalFrame>
        )}
      </AnimatePresence>

      {/* ── Console Play Assurance Modal ───────────────────────────────────── */}
      <AnimatePresence>
        {consoleModal?.show && (
          <ModalFrame onClose={() => setConsoleModal(null)} position="center" className="w-full max-w-sm glass rounded-2xl border border-glass-border p-6 flex flex-col items-center text-center shadow-2xl overflow-y-auto max-h-[92dvh]">
              <div className="w-16 h-16 rounded-full bg-accent-primary/10 flex items-center justify-center mb-4">
                <Gamepad2 size={32} className="text-accent-primary" />
              </div>
              <h3 className="text-lg font-bold text-text-primary mb-2">Play on {consoleModal.platform}</h3>
              <p className="text-sm text-text-secondary leading-relaxed mb-6">
                Turn on your {consoleModal.platform} and launch <strong>{consoleModal.campaignTitle}</strong>. 
                Rest assured, your telemetry tracking is actively capturing data and you will be rewarded with NRT!
              </p>
              <button
                onClick={() => setConsoleModal(null)}
                className="w-full py-3 bg-accent-primary text-primary-foreground font-bold rounded-xl shadow-lg shadow-accent-primary/20 active:scale-[0.98] transition-transform"
              >
                Got it
              </button>
            </ModalFrame>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
