import { create } from 'zustand';
import { supabase } from '@/lib/supabase';

interface SystemSettings {
  spCashbackPercentage: number;
  ispCashbackPercentage: number;
  gbPerNrt: number;
  nrtUsdValue: number;
  targetReachCostUsd: number;
  featuredCampaignFeeNrt: number;
  featuredMaxSlots: number;
  featuredDurationDays: number;
  notificationsEnabled: boolean;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
}

interface SystemStore {
  settings: SystemSettings;
  isLoading: boolean;
  fetchSettings: () => Promise<void>;
  updateNotificationSettings: (updates: Partial<Pick<SystemSettings, 'notificationsEnabled' | 'soundEnabled' | 'vibrationEnabled'>>) => void;
}

export const useSystemStore = create<SystemStore>((set) => ({
  settings: {
    spCashbackPercentage: 10,
    ispCashbackPercentage: 5,
    gbPerNrt: 2250, // Default fallback
    nrtUsdValue: 0.005, // Default fallback
    targetReachCostUsd: 0.10, // Default fallback
    featuredCampaignFeeNrt: 50, // Default fallback
    featuredMaxSlots: 5,
    featuredDurationDays: 7,
    notificationsEnabled: true,
    soundEnabled: true,
    vibrationEnabled: true,
  },
  isLoading: false,
  updateNotificationSettings: (updates) => set((state) => ({
    settings: { ...state.settings, ...updates }
  })),
  fetchSettings: async () => {
    set({ isLoading: true });
    try {
      const { data, error } = await supabase
        .from('kv_settings')
        .select('key, value')
        .in('key', ['system_config', 'reward_config', 'featured_campaign_config']);
      
      if (error) {
        console.error('Error fetching system settings:', error);
      } else if (data && data.length > 0) {
        // The admin screens save settings as JSON text, so read both forms.
        const read = (key: string) => {
          const value = data.find(s => s.key === key)?.value;
          return (typeof value === 'string' ? JSON.parse(value) : value) || {};
        };
        const config = read('system_config');
        const rewardConfig = read('reward_config');
        const parsedFeatured = read('featured_campaign_config');
        
        set({
          settings: {
            spCashbackPercentage: Number(rewardConfig.spCashbackPct ?? config.spCashbackPercentage ?? 10),
            ispCashbackPercentage: Number(rewardConfig.ispCashbackPct ?? config.ispCashbackPercentage ?? 5),
            gbPerNrt: Number(rewardConfig.gbPerNrt || 2250),
            nrtUsdValue: Number(rewardConfig.nrtUsdValue || 0.005),
            targetReachCostUsd: Number(rewardConfig.targetReachCostUsd || 0.10),
            featuredCampaignFeeNrt: Number(parsedFeatured.feeNrt || 50),
            featuredMaxSlots: Number(parsedFeatured.maxFeaturedSlots || 5),
            featuredDurationDays: Number(parsedFeatured.durationDays || 7),
            notificationsEnabled: config.notificationsEnabled ?? true,
            soundEnabled: config.soundEnabled ?? true,
            vibrationEnabled: config.vibrationEnabled ?? true,
          }
        });
      }
    } catch (err) {
      console.error('SystemStore fetch error:', err);
    } finally {
      set({ isLoading: false });
    }
  }
}));
