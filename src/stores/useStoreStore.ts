import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { customStorage } from '@/lib/storage';
import { supabase } from '@/lib/supabase';
import { fetchProviderKeys, replaceProviderKey } from '@/lib/providerKeys';
import { useAuthStore } from './useAuthStore';
import { useWalletStore } from './useWalletStore';

export interface TargetLocation {
  id?: string;
  name: string;
  lat: number;
  lon: number;
  radiusKm: number;
}

export interface StoreService {
  id: string;
  name: string;
  category: string;
  description?: string;
  webUrl?: string;
  androidUrl?: string;
  iosUrl?: string;
  linuxUrl?: string;
  logoUrl?: string;
  status: 'pending_verification' | 'active' | 'suspended';
  verified: boolean;
  businessAddress?: string;
  businessRegNumber?: string;
  apiKey?: string;
  createdAt: string;
}

export interface StoreCampaign {
  logo_url?: string;
  id: string;
  serviceId?: string; // links to store service
  name: string;
  targetLocation: TargetLocation[];
  budgetNrt: number;
  rewardRate: number;
  startDate: string;
  endDate: string;
  isRecurring: boolean;
  status: 'active' | 'paused' | 'completed';
  createdAt: string;
  country?: string;
  spentNrt: number;
  isFeatured?: boolean;
  featuredFeeNrt?: number;
  customTargetIncentiveUsd?: number | null;
}

export interface CheckoutSession {
  id: string;
  merchantId: string;
  merchantName: string;
  amountNrt: number;
  description: string;
  status: 'pending' | 'success' | 'failed' | 'expired';
  createdAt: string;
  expiresAt: string;
  qrPayload: string;
}

interface StoreStore {
  services: StoreService[];
  campaigns: StoreCampaign[];
  profileId: string | null;
  profileLogo: string | null;
  storeApiKey: string | null;
  checkoutSessions: CheckoutSession[];
  isLoading: boolean;
  error: string | null;
  
  initialize: (storeId: string) => Promise<void>;
  
  // Store Service actions (new — mirrors SP service flow)
  addStoreService: (service: Omit<StoreService, 'id' | 'createdAt' | 'status' | 'verified'>) => Promise<StoreService>;
  
  updateStoreService: (id: string, updates: Partial<Omit<StoreService, 'id' | 'createdAt' | 'status' | 'verified' | 'apiKey'>>) => Promise<void>;
  replaceServiceKey: (id: string) => Promise<string>;
  
  // Campaign actions
  addCampaign: (campaign: Omit<StoreCampaign, 'id' | 'createdAt' | 'status' | 'spentNrt'>) => Promise<StoreCampaign>;
  updateCampaign: (id: string, updates: Partial<StoreCampaign>) => Promise<void>;
  stopCampaign: (id: string) => Promise<{ refundedAmount: number }>;
  deleteCampaign: (id: string) => Promise<void>;
 
  // Checkout
  createCheckoutSession: (amountNrt: number, description: string) => Promise<CheckoutSession>;

  // Clear state
  clear: () => void;
}

export const useStoreStore = create<StoreStore>()(
  persist(
    (set, get) => ({
      services: [],
      campaigns: [],
      profileId: null,
      profileLogo: null,
      storeApiKey: null,
      checkoutSessions: [],
      isLoading: false,
      error: null,
      
      clear: () => set({
        services: [], campaigns: [], profileId: null, profileLogo: null, storeApiKey: null, checkoutSessions: [], error: null
      }),
      
      initialize: async (userId: string) => {
        set({ isLoading: true, error: null });
        
        try {
          const role = useAuthStore.getState().active_role;
          let profileId = userId;
          
          if (role === 'store') {
            const { data: storeProfile } = await supabase
              .from('store_profiles')
              .select('id, platform_key')
              .eq('user_id', userId)
              .maybeSingle();

            if (storeProfile) {
              profileId = storeProfile.id;
              set({ profileId: storeProfile.id });

              // ✅ Only FETCH the API key — never auto-generate.
              // Key is only created when admin approves a store service.
              const { data: storeKey } = await supabase
                .from('store_api_keys')
                .select('sdk_key')
                .eq('store_id', storeProfile.id)
                .maybeSingle();

              if (storeKey) {
                set({ storeApiKey: storeKey.sdk_key });
              }
              // If no key exists, storeApiKey stays null (awaiting admin approval)
            } else {
              // Create profile without generating API key
              // The page can run this twice at once, so an existing row is not an error.
              await supabase.from('store_profiles')
                .upsert({ user_id: userId, store_name: 'Alpha Store' }, { onConflict: 'user_id', ignoreDuplicates: true });
              const { data: newStoreProfile } = await supabase
                .from('store_profiles')
                .select('id')
                .eq('user_id', userId)
                .maybeSingle();
              if (newStoreProfile) {
                profileId = newStoreProfile.id;
                set({ profileId: newStoreProfile.id });
              }
              // storeApiKey stays null — user must create a service and get admin approval
            }
          }

          // Fetch store services (type = 'store' in services table)
          const { data: dbServices } = await supabase
            .from('services')
            .select('*')
            .eq('store_id', profileId)
            .eq('service_type', 'store')
            // approved first: the dashboard shows the first one, and only an approved service has a key
            .order('verified', { ascending: false, nullsFirst: false }).order('created_at');
          
          if (dbServices) {
            const keys = await fetchProviderKeys();
            const mappedServices = dbServices.map(d => ({
              id: d.id,
              name: d.name,
              category: d.category,
              description: d.description,
              webUrl: d.web_url,
              androidUrl: d.android_url,
              iosUrl: d.ios_url,
              linuxUrl: d.linux_url,
              logoUrl: d.logo_url,
              status: d.status,
              verified: d.verified,
              businessAddress: d.business_address,
              businessRegNumber: d.business_reg_number,
              apiKey: keys.get(d.id),
              createdAt: d.created_at
            }));
            set({ services: mappedServices });
          }

          // Fetch campaigns
          const { data: campaignsRes, error: campaignsError } = await supabase
            .from('campaigns')
            .select('*')
            .eq('store_id', profileId);

          if (campaignsError) throw campaignsError;

          const campaignsData: StoreCampaign[] = campaignsRes.map(d => ({
            id: d.id,
            name: d.title,
            serviceId: d.store_service_id || undefined,
            targetLocation: d.target_locations || [],
            budgetNrt: d.total_budget,
            rewardRate: d.reward_rate_per_gb,
            startDate: d.start_date,
            endDate: d.end_date,
            isRecurring: d.is_recurring,
            status: d.status,
            createdAt: d.created_at,
            country: d.country,
            spentNrt: d.budget_spent,
            logo_url: undefined
          }));

          set({ campaigns: campaignsData, isLoading: false });
        } catch (err: any) {
          console.error('Store Init Error:', err);
          set({ isLoading: false, error: err.message });
        }
      },

      addStoreService: async (service) => {
        set({ isLoading: true, error: null });
        try {
          const { data: { user } } = await supabase.auth.getUser();
          if (!user) throw new Error('Not authenticated');

          const { data: profile } = await supabase
            .from('store_profiles')
            .select('id')
            .eq('user_id', user.id)
            .maybeSingle();

          // Create profile if it doesn't exist yet
          let storeProfileId = profile?.id;
          if (!storeProfileId) {
            const { data: newProfile } = await supabase
              .from('store_profiles')
              .insert({ user_id: user.id, store_name: service.name })
              .select('id')
              .single();
            storeProfileId = newProfile?.id;
            if (storeProfileId) set({ profileId: storeProfileId });
          }

          if (!storeProfileId) throw new Error('Could not create store profile');

          const dbService = {
            service_type: 'store',
            store_id: storeProfileId,
            name: service.name,
            category: service.category,
            description: service.description,
            web_url: service.webUrl,
            android_url: service.androidUrl,
            ios_url: service.iosUrl,
            linux_url: service.linuxUrl,
            logo_url: service.logoUrl,
            business_address: service.businessAddress,
            business_reg_number: service.businessRegNumber,
            status: 'pending_verification',
            verified: false,
          };

          const { data, error } = await supabase.from('services').insert(dbService).select().single();
          if (error) throw error;

          const newService: StoreService = {
            id: data.id,
            name: data.name,
            category: data.category,
            description: data.description,
            webUrl: data.web_url,
            androidUrl: data.android_url,
            iosUrl: data.ios_url,
            linuxUrl: data.linux_url,
            logoUrl: data.logo_url,
            status: data.status,
            verified: data.verified,
            businessAddress: data.business_address,
            businessRegNumber: data.business_reg_number,
            createdAt: data.created_at,
          };

          set(state => ({ services: [...state.services, newService], isLoading: false }));
          return newService;
        } catch (err: any) {
          set({ error: err.message, isLoading: false });
          throw err;
        }
      },
      
      updateStoreService: async (id, updates) => {
        // Status and approval are not here: only an admin can change those.
        const { data, error } = await supabase.from('services').update({
          name: updates.name,
          category: updates.category,
          description: updates.description,
          web_url: updates.webUrl,
          android_url: updates.androidUrl,
          ios_url: updates.iosUrl,
          linux_url: updates.linuxUrl,
          logo_url: updates.logoUrl,
          business_address: updates.businessAddress,
          business_reg_number: updates.businessRegNumber,
        }).eq('id', id).select('id').maybeSingle();
        if (error) throw error;
        if (!data) throw new Error('This service could not be saved. It may have been removed.');
        set(state => ({ services: state.services.map(s => s.id === id ? { ...s, ...updates } : s) }));
      },

      replaceServiceKey: async (id) => {
        const apiKey = await replaceProviderKey('service', id);
        set(state => ({ services: state.services.map(s => s.id === id ? { ...s, apiKey } : s) }));
        return apiKey;
      },

      addCampaign: async (campaign) => {
        set({ isLoading: true, error: null });
        try {
          const { data: { user } } = await supabase.auth.getUser();
          if (!user) throw new Error('Not authenticated');

          const { data: profile } = await supabase.from('store_profiles').select('id').eq('user_id', user.id).single();
          if (!profile) throw new Error('Store Profile not found');

          const { data, error } = await supabase.rpc('create_campaign_with_escrow', {
            p_creator_id: user.id,
            p_sp_id: null,
            p_isp_id: null,
            p_service_id: null,
            p_network_id: null,
            p_store_id: profile.id,
            p_title: campaign.name,
            p_reward_rate_per_gb: campaign.rewardRate,
            p_total_budget: campaign.budgetNrt,
            p_start_date: campaign.startDate,
            p_end_date: campaign.endDate,
            p_is_recurring: campaign.isRecurring,
            p_country: campaign.country,
            p_target_locations: campaign.targetLocation,
            p_is_featured: campaign.isFeatured || false,
            p_featured_fee_nrt: campaign.featuredFeeNrt || 0,
            p_custom_target_incentive_usd: campaign.customTargetIncentiveUsd || null
          });

          if (error) throw error;
          if (data.status === 'error') throw new Error(data.message);
          
          // Link store_service_id if provided
          if (campaign.serviceId && data.campaign_id) {
            await supabase
              .from('campaigns')
              .update({ store_service_id: campaign.serviceId })
              .eq('id', data.campaign_id);
          }

          const { data: newCampaignData, error: fetchError } = await supabase.from('campaigns').select('*').eq('id', data.campaign_id).single();
          if (fetchError) throw fetchError;
          
          const newCampaign: StoreCampaign = {
            id: newCampaignData.id,
            name: newCampaignData.title,
            serviceId: newCampaignData.store_service_id || campaign.serviceId,
            targetLocation: newCampaignData.target_locations || [],
            budgetNrt: newCampaignData.total_budget,
            rewardRate: newCampaignData.reward_rate_per_gb,
            startDate: newCampaignData.start_date,
            endDate: newCampaignData.end_date,
            isRecurring: newCampaignData.is_recurring,
            status: newCampaignData.status,
            createdAt: newCampaignData.created_at,
            country: newCampaignData.country,
            spentNrt: newCampaignData.budget_spent,
            logo_url: undefined
          };
          
          set((state) => ({ campaigns: [...state.campaigns, newCampaign], isLoading: false }));
          return newCampaign;
        } catch (err: any) {
          set({ error: err.message, isLoading: false });
          throw err;
        }
      },
      
      updateCampaign: async (id, updates) => {
        set({ isLoading: true, error: null });
        try {
          const dbUpdates: any = {};
          if (updates.name !== undefined) dbUpdates.title = updates.name;
          if (updates.budgetNrt !== undefined) dbUpdates.total_budget = updates.budgetNrt;
          if (updates.rewardRate !== undefined) dbUpdates.reward_rate_per_gb = updates.rewardRate;
          if (updates.startDate !== undefined) dbUpdates.start_date = updates.startDate;
          if (updates.endDate !== undefined) dbUpdates.end_date = updates.endDate;
          if (updates.isRecurring !== undefined) dbUpdates.is_recurring = updates.isRecurring;
          if (updates.status !== undefined) dbUpdates.status = updates.status;
          if (updates.country !== undefined) dbUpdates.country = updates.country;
          if (updates.targetLocation !== undefined) dbUpdates.target_locations = updates.targetLocation;
          if (updates.serviceId !== undefined) dbUpdates.store_service_id = updates.serviceId;

          const { error } = await supabase.from('campaigns').update(dbUpdates).eq('id', id);
          if (error) throw error;

          set((state) => ({
            campaigns: state.campaigns.map(c => c.id === id ? { ...c, ...updates } : c),
            isLoading: false
          }));
        } catch (err: any) {
          set({ error: err.message, isLoading: false });
          throw err;
        }
      },
      
      stopCampaign: async (id) => {
        set({ isLoading: true, error: null });
        try {
          const { data: { user } } = await supabase.auth.getUser();
          if (!user) throw new Error('Not authenticated');

          const { data, error } = await supabase.rpc('stop_campaign', {
             p_user_id: user.id,
             p_campaign_id: id
          });

          if (error) throw error;
          
          set((state) => ({
            campaigns: state.campaigns.map(c => c.id === id ? { ...c, status: 'completed' } : c),
            isLoading: false
          }));

          useWalletStore.getState().fetchBalance(user.id);
          
          return { refundedAmount: data.refunded_amount };
        } catch (err: any) {
          set({ error: err.message, isLoading: false });
          throw err;
        }
      },

      deleteCampaign: async (id) => {
        set({ isLoading: true, error: null });
        try {
          const { error } = await supabase.from('campaigns').delete().eq('id', id);
          if (error) throw error;
          set((state) => ({ campaigns: state.campaigns.filter(c => c.id !== id), isLoading: false }));
        } catch (err: any) {
          set({ error: err.message, isLoading: false });
          throw err;
        }
      },

      createCheckoutSession: async (amountNrt, description) => {
        set({ isLoading: true, error: null });
        try {
          const { data: { user } } = await supabase.auth.getUser();
          if (!user) throw new Error('Not authenticated');

          const { data: profile } = await supabase.from('store_profiles').select('id, store_name').eq('user_id', user.id).single();
          if (!profile) throw new Error('Store Profile not found');

          const expiresAt = new Date();
          expiresAt.setMinutes(expiresAt.getMinutes() + 15);

          const { data, error } = await supabase.from('scan2pay_sessions').insert({
            merchant_id: user.id,
            amount_nrt: amountNrt,
            description,
            expires_at: expiresAt.toISOString(),
            status: 'pending'
          }).select().single();

          if (error) throw error;

          const newSession: CheckoutSession = {
            id: data.id,
            merchantId: data.merchant_id,
            merchantName: profile.store_name,
            amountNrt: data.amount_nrt,
            description: data.description,
            status: data.status,
            createdAt: data.created_at,
            expiresAt: data.expires_at,
            qrPayload: btoa(JSON.stringify({ sessionId: data.id, amountNrt, merchantName: profile.store_name }))
          };

          set(state => ({
            checkoutSessions: [newSession, ...state.checkoutSessions],
            isLoading: false
          }));

          return newSession;
        } catch (err: any) {
          set({ error: err.message, isLoading: false });
          throw err;
        }
      }

    }),
    {
      name: 'netreward-store-storage',
      storage: createJSONStorage(() => customStorage),
      partialize: (state) => ({ 
        campaigns: state.campaigns,
        services: state.services,
        checkoutSessions: state.checkoutSessions 
      }),
    }
  )
);
