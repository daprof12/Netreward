import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/stores/useAuthStore';
import { campaignIsOver } from '@/lib/campaignEnd';

// Note: Using standard interfaces that match our Supabase DB schema
export interface Campaign {
  id: string;
  sp_id: string;
  isp_id: string;
  service_id: string | null;
  title: string;
  target_app: string;
  reward_rate_per_gb: number;
  total_budget: number;
  budget_spent: number;
  status: 'draft' | 'active' | 'paused' | 'completed';
  logo_url?: string;
  creator_name?: string;
  category?: string;
  target_locations?: any[];
  country?: string;
  is_featured?: boolean;
  custom_target_incentive_usd?: number | null;
  created_at?: string;
  web_url?: string | null;
  android_url?: string | null;
  ios_url?: string | null;
  android_package_name?: string | null;
  ios_bundle_id?: string | null;
  steam_url?: string | null;
  playstation_url?: string | null;
  xbox_url?: string | null;
  oculus_url?: string | null;
  nintendo_url?: string | null;
}

export interface UserCampaign {
  id: string;
  campaign_id: string;
  data_consumed_gb: number;
  nrt_earned: number;
  status: string;
}

// Store campaigns point to their service through store_service_id. It is read separately because older databases lack that column.
async function attachStoreServices(campaigns: any[]) {
  const ids = [...new Set(campaigns.map(c => c?.store_service_id).filter(Boolean))];
  if (ids.length === 0) return;
  const { data } = await supabase
    .from('services')
    .select('id, name, logo_url, category, web_url, android_url, ios_url, android_package_name, ios_bundle_id, steam_url, playstation_url, xbox_url, oculus_url, nintendo_url')
    .in('id', ids);
  const byId = new Map((data || []).map((s: any) => [s.id, s]));
  campaigns.forEach(c => { if (c?.store_service_id && !c.svc) c.svc = byId.get(c.store_service_id) ?? null; });
}

export function useCampaigns() {
  const { user } = useAuthStore();
  const queryClient = useQueryClient();

  // Helper to extract a single object from potential array (Supabase join behavior)
  const getSingle = (val: any) => Array.isArray(val) ? val[0] : val;

  // Helper to resolve creator name — same pattern as adminApi.ts
  // If the profile was auto-created with the 'Alpha SP/ISP' sentinel name,
  // fall through to the linked user's display_name instead.
  const resolveCreatorName = (sp: any, isp: any, svc: any, net: any): string => {
    if (sp) {
      return sp.company_name === 'Alpha SP'
        ? sp.users?.display_name || sp.company_name
        : sp.company_name;
    }
    if (isp) {
      return isp.isp_name === 'Alpha ISP'
        ? isp.users?.display_name || isp.isp_name
        : isp.isp_name;
    }
    return svc?.name || net?.name || 'NetReward Partner';
  };

  // Fetch all active campaigns
  const { data: activeCampaigns, isLoading: isLoadingCampaigns } = useQuery({
    queryKey: ['campaigns', 'active', user?.id],
    enabled: !!user, // signed-out visitors get an empty list, which would then be cached
    queryFn: async () => {
      const { data, error } = await supabase
        .from('campaigns')
        .select(`
          *,
          sp:sp_profiles (company_name, logo_url, users (display_name)),
          isp:isp_profiles (isp_name, logo_url, users (display_name)),
          svc:services!service_id (name, logo_url, category, web_url, android_url, ios_url, android_package_name, ios_bundle_id, steam_url, playstation_url, xbox_url, oculus_url, nintendo_url),
          net:networks (name, logo_url, category)
        `)
        .eq('status', 'active');

      if (error) {
        console.error('Error fetching campaigns:', error);
        throw error;
      }

      await attachStoreServices(data || []);

      const normalized = (data || []).filter((camp: any) => !campaignIsOver(camp)).map((camp: any) => {
        const sp = getSingle(camp.sp);
        const isp = getSingle(camp.isp);
        const svc = getSingle(camp.svc);
        const net = getSingle(camp.net);

        // Resolve users sub-object (may also be wrapped in array by Supabase)
        if (sp && Array.isArray(sp.users)) sp.users = sp.users[0];
        if (isp && Array.isArray(isp.users)) isp.users = isp.users[0];

        return {
          ...camp,
          target_app: svc?.name || net?.name || camp.title || 'App Service',
          logo_url: svc?.logo_url || net?.logo_url || sp?.logo_url || isp?.logo_url || null,
          creator_name: resolveCreatorName(sp, isp, svc, net),
          creator_logo: sp?.logo_url || isp?.logo_url || null,
          category: svc?.category || net?.category || (sp ? 'Service' : isp ? 'Network' : 'General'),
          target_locations: camp.target_locations || [],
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

      return normalized as Campaign[];
    },
    staleTime: 1000 * 60 * 5,
  });

  // Fetch campaigns the current user is enrolled in
  const { data: userEnrollments, isLoading: isLoadingEnrollments } = useQuery({
    queryKey: ['user_campaigns', user?.id],
    queryFn: async () => {
      if (!user) return [];

      const { data, error } = await supabase
        .from('user_campaigns')
        .select(`
          *,
          campaigns:campaigns!campaign_id (
            *,
            sp:sp_profiles (company_name, logo_url, users (display_name)),
            isp:isp_profiles (isp_name, logo_url, users (display_name)),
            svc:services!service_id (name, logo_url, category, web_url, android_url, ios_url, android_package_name, ios_bundle_id, steam_url, playstation_url, xbox_url, oculus_url, nintendo_url),
            net:networks (name, logo_url, category)
          )
        `)
        .eq('user_id', user.id);

      if (error) {
        console.error('Error fetching user enrollments:', error);
        throw error;
      }

      await attachStoreServices((data || []).map((en: any) => en.campaigns));

      return (data || []).map((en: any) => {
        // The campaign was stopped or deleted, so it is no longer readable. Keep the row (the earnings are still the user's) with a stand-in,
        // because every page reads the campaign's fields.
        if (!en.campaigns) {
          return {
            ...en,
            status: 'completed',
            campaigns: {
              id: `ended-${en.id}`, title: 'Campaign ended', target_app: 'Campaign ended', creator_name: 'No longer available',
              status: 'completed', category: 'General', target_locations: [], logo_url: null, creator_logo: null,
              reward_rate_per_gb: 0, total_budget: 0, budget_spent: 0,
            },
          };
        }
        const camp = en.campaigns;
        const sp = getSingle(camp.sp);
        const isp = getSingle(camp.isp);
        const svc = getSingle(camp.svc);
        const net = getSingle(camp.net);

        if (sp && Array.isArray(sp.users)) sp.users = sp.users[0];
        if (isp && Array.isArray(isp.users)) isp.users = isp.users[0];

        return {
          ...en,
          campaigns: {
            ...camp,
            target_app: svc?.name || net?.name || camp.title || 'App Service',
            logo_url: svc?.logo_url || net?.logo_url || sp?.logo_url || isp?.logo_url || null,
            creator_name: resolveCreatorName(sp, isp, svc, net),
            creator_logo: sp?.logo_url || isp?.logo_url || null,
            category: svc?.category || net?.category || (sp ? 'Service' : isp ? 'Network' : 'General'),
            target_locations: camp.target_locations || [],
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
          }
        };
      });
    },
    enabled: !!user,
    staleTime: 1000 * 60 * 5,
    refetchInterval: 5 * 60_000, // changes arrive live, this is only a safety net
  });

  // Mutation to join a campaign
  const joinCampaignMutation = useMutation({
    mutationFn: async (campaignId: string) => {
      if (!user) throw new Error("Must be logged in to join campaign");

      const { data, error } = await supabase
        .from('user_campaigns')
        .insert({
          user_id: user.id,
          campaign_id: campaignId,
          status: 'active'
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user_campaigns', user?.id] });
    }
  });

  // Mutation to leave/unjoin a campaign
  const leaveCampaignMutation = useMutation({
    mutationFn: async (campaignId: string) => {
      if (!user) throw new Error("Must be logged in to leave campaign");

      const { error } = await supabase
        .from('user_campaigns')
        .delete()
        .eq('user_id', user.id)
        .eq('campaign_id', campaignId);

      if (error) throw error;
      return true;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user_campaigns', user?.id] });
    }
  });

  return {
    activeCampaigns,
    userEnrollments,
    isLoading: isLoadingCampaigns || isLoadingEnrollments,
    joinCampaign: joinCampaignMutation.mutateAsync,
    isJoining: joinCampaignMutation.isPending,
    leaveCampaign: leaveCampaignMutation.mutateAsync,
    isLeaving: leaveCampaignMutation.isPending
  };
}
