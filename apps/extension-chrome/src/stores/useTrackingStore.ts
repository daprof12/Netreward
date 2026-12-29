import { create } from 'zustand';
import { supabase } from '../lib/supabase';

interface TrackingState {
  isTracking: boolean;
  todayBytes: number;
  todayNrtEarned: number;
  activeCampaignCount: number;
  nrtBalance: number;
  campaigns: any[];
  recentActivity: any[];
  /** Earned with campaigns and not yet moved to the wallet. */
  unclaimed: number;
  totalEarned: number;
  deviceCount: number;
  toggleTracking: () => void;
  loadTracking: () => Promise<void>;
  claim: (userId: string) => Promise<string | null>;
  fetchDashboardData: (userId: string) => Promise<void>;
  fetchCampaigns: (userId: string) => Promise<void>;
}

export const useTrackingStore = create<TrackingState>((set, get) => ({
  isTracking: true,
  todayBytes: 0,
  todayNrtEarned: 0,
  activeCampaignCount: 0,
  nrtBalance: 0,
  campaigns: [],
  recentActivity: [],
  unclaimed: 0,
  totalEarned: 0,
  deviceCount: 0,

  loadTracking: async () => {
    if (typeof chrome === 'undefined' || !chrome.storage) return;
    const saved = await chrome.storage.local.get('nrt_tracking_enabled');
    set({ isTracking: saved.nrt_tracking_enabled !== false });
  },

  /** Moves everything earned to the wallet. Returns what went wrong, or null. */
  claim: async (userId) => {
    const { data, error } = await supabase.rpc('claim_all_rewards', { p_user_id: userId });
    await get().fetchDashboardData(userId);
    return error?.message ?? (data?.success ? null : data?.message ?? 'Nothing to claim yet.');
  },

  toggleTracking: () => {
    const newState = !get().isTracking;
    set({ isTracking: newState });
    // Notify the service worker
    if (typeof chrome !== 'undefined' && chrome.runtime) {
      chrome.runtime.sendMessage({ type: 'TOGGLE_TRACKING', enabled: newState });
    }
  },

  fetchDashboardData: async (userId: string) => {
    try {
      // Fetch wallet balance
      const { data: wallet } = await supabase
        .from('wallets')
        .select('nrt_balance, unclaimed_nrt')
        .eq('user_id', userId)
        .maybeSingle();

      // Joined campaigns and what they earned
      const { data: enrollments } = await supabase
        .from('user_campaigns')
        .select('nrt_earned, unclaimed_nrt, campaigns(status)')
        .eq('user_id', userId);
      const { count: devices } = await supabase.from('devices').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('status', 'active');
      const sum = (k: 'nrt_earned' | 'unclaimed_nrt') => (enrollments ?? []).reduce((n, e) => n + Number(e[k] || 0), 0);

      // Today on all devices, also removed ones: one row per hour, the last one is now. NRT is the person's own share.
      const now = new Date(), midnight = new Date();
      midnight.setHours(0, 0, 0, 0);
      const { data: hours } = await supabase.rpc('get_user_device_stats', { p_user_id: userId, p_time_filter: '24H' });
      const today = ((hours as { data_gb: number; nrt_earned: number }[] | null) ?? []).slice(-(Math.floor((now.getTime() - midnight.getTime()) / 3600000) + 1));

      set({
        nrtBalance: Number(wallet?.nrt_balance || 0),
        unclaimed: Math.max(sum('unclaimed_nrt'), Number(wallet?.unclaimed_nrt || 0)),
        totalEarned: sum('nrt_earned'),
        deviceCount: devices ?? 0,
        activeCampaignCount: (enrollments ?? []).filter((e: any) => e.campaigns?.status === 'active').length,
        todayBytes: today.reduce((n, h) => n + Number(h.data_gb || 0) * 1e9, 0),
        todayNrtEarned: today.reduce((n, h) => n + Number(h.nrt_earned || 0), 0),
      });
    } catch (e) {
      console.error('Dashboard data error:', e);
    }
  },

  fetchCampaigns: async (userId: string) => {
    try {
      const { data: enrollments } = await supabase
        .from('user_campaigns')
        .select('*, campaigns(*)')
        .eq('user_id', userId);

      const { data: available, error } = await supabase
        .from('campaigns')
        .select(`
          *,
          sp:sp_profiles (company_name, logo_url, users (display_name)),
          isp:isp_profiles (isp_name, logo_url, users (display_name)),
          svc:services!service_id (name, logo_url, category, web_url, android_url, ios_url, android_package_name, ios_bundle_id, steam_url, playstation_url, xbox_url, oculus_url, nintendo_url),
          net:networks (name, logo_url, category)
        `)
        .eq('status', 'active')
        .limit(50);

      if (error) throw error;
      // A store's campaign names its service in another column.
      const storeIds = [...new Set((available || []).map((c: any) => c.store_service_id).filter(Boolean))];
      const { data: storeServices } = storeIds.length ? await supabase.from('services')
        .select('id, name, logo_url, category, web_url, android_url, ios_url, android_package_name, ios_bundle_id, steam_url, playstation_url, xbox_url, oculus_url, nintendo_url').in('id', storeIds) : { data: [] };

      const getSingle = (val: any) => Array.isArray(val) ? val[0] : val;

      // Profiles made automatically are called "Alpha SP" or "Alpha ISP"; the person's own name says more.
      const named = (p: any, name?: string) => (name?.startsWith('Alpha ') && getSingle(p.users)?.display_name) || name;
      const enrolledIds = new Set((enrollments || []).map((e: any) => e.campaign_id));
      const allCampaigns = (available || []).map((c: any) => {
        const sp = getSingle(c.sp);
        const isp = getSingle(c.isp);
        const svc: any = getSingle(c.svc) ?? storeServices?.find((x: any) => x.id === c.store_service_id);
        const net = getSingle(c.net);

        return {
          ...c,
          target_app: svc?.name || net?.name || c.title || 'App Service',
          logo_url: svc?.logo_url || net?.logo_url || sp?.logo_url || isp?.logo_url || null,
          provider_name: named(sp, sp?.company_name) || named(isp, isp?.isp_name) || svc?.name || net?.name || 'NetReward Partner',
          category: svc?.category || net?.category || (sp ? 'Service' : isp ? 'Network' : 'General'),
          enrolled: enrolledIds.has(c.id),
          enrollment: (enrollments || []).find((e: any) => e.campaign_id === c.id),
          web_url: svc?.web_url || null,
          android_url: svc?.android_url || null,
          ios_url: svc?.ios_url || null,
          android_package_name: svc?.android_package_name || null,
          ios_bundle_id: svc?.ios_bundle_id || null,
          steam_url: svc?.steam_url || null,
          playstation_url: svc?.playstation_url || null,
          xbox_url: svc?.xbox_url || null,
          oculus_url: svc?.oculus_url || null,
          nintendo_url: svc?.nintendo_url || null
        };
      });

      // Fetch recent activity
      const { data: activity } = await supabase
        .from('device_data_sessions')
        .select('campaign_id, session_end')
        .order('session_end', { ascending: false })
        .limit(20);

      set({ campaigns: allCampaigns, recentActivity: activity || [] });
    } catch (e) {
      console.error('Campaigns error:', e);
    }
  },
}));
