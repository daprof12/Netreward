import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/stores/useAuthStore';

// We allow platform to be a generic string (dynamic service.id or service.name)
// but keep the legacy type for backward compatibility.
export type LegacyPlatformKey =
  | 'playstation' | 'xbox' | 'steam' | 'oculus_vr' | 'nintendo_switch' | 'android' | 'ios' | 'web'
  | 'netflix' | 'spotify' | 'youtube' | 'tiktok' | 'instagram' | 'facebook';

export interface LinkedAccount {
  id: string;
  user_id: string;
  platform: string; // The UUID or legacy key
  platform_username: string;
  display_name: string | null;
  verified: boolean;
  linked_at: string;
  updated_at: string;
}

// Fallback metadata for legacy platform accounts that don't have a record in `services`
export const LEGACY_PLATFORMS: Record<string, { label: string; color: string; category: string }> = {
  playstation: { label: 'PlayStation', color: '#003791', category: 'Gaming' },
  xbox: { label: 'Xbox', color: '#107C10', category: 'Gaming' },
  steam: { label: 'Steam', color: '#1B2838', category: 'Gaming' },
  oculus_vr: { label: 'Oculus VR', color: '#8B5CF6', category: 'Gaming' },
  nintendo_switch: { label: 'Nintendo Switch', color: '#E60012', category: 'Gaming' },
  android: { label: 'Android', color: '#3DDC84', category: 'Gaming' },
  ios: { label: 'iOS (Apple)', color: '#A2AAAD', category: 'Gaming' },
  web: { label: 'Web Browser', color: '#F97316', category: 'SaaS' },
  netflix: { label: 'Netflix', color: '#E50914', category: 'Streaming' },
  spotify: { label: 'Spotify', color: '#1DB954', category: 'Streaming' },
  youtube: { label: 'YouTube', color: '#FF0000', category: 'Streaming' },
  tiktok: { label: 'TikTok', color: '#010101', category: 'Social' },
  instagram: { label: 'Instagram', color: '#E1306C', category: 'Social' },
  facebook: { label: 'Facebook', color: '#1877F2', category: 'Social' },
};

const QUERY_KEY = 'linked_accounts';

export function useLinkedAccounts() {
  const { user } = useAuthStore();
  const queryClient = useQueryClient();

  const { data: linkedAccounts = [], isLoading } = useQuery({
    queryKey: [QUERY_KEY, user?.id],
    queryFn: async () => {
      if (!user) return [];
      try {
        const { data, error } = await supabase
          .from('gaming_accounts')
          .select('*')
          .eq('user_id', user.id)
          .order('linked_at', { ascending: true });

        if (error) {
          console.warn('[useLinkedAccounts] Query error:', error.message);
          return [];
        }
        return (data || []) as LinkedAccount[];
      } catch {
        return [];
      }
    },
    enabled: !!user,
    staleTime: 1000 * 60 * 5,
  });

  const linkAccountMutation = useMutation({
    mutationFn: async ({ platform, username, displayName }: { platform: string; username: string; displayName: string }) => {
      if (!user) throw new Error('Must be logged in');
      const { data, error } = await supabase
        .from('gaming_accounts')
        .insert({
          user_id: user.id,
          platform,
          platform_username: username.trim(),
          display_name: displayName,
        })
        .select()
        .single();
      if (error) throw error;
      return data as LinkedAccount;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [QUERY_KEY, user?.id] });
    },
  });

  const unlinkAccountMutation = useMutation({
    mutationFn: async (accountId: string) => {
      const { error } = await supabase
        .from('gaming_accounts')
        .delete()
        .eq('id', accountId);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [QUERY_KEY, user?.id] });
    },
  });

  const updateAccountMutation = useMutation({
    mutationFn: async ({ accountId, username }: { accountId: string; username: string }) => {
      const { data, error } = await supabase
        .from('gaming_accounts')
        .update({ platform_username: username.trim() })
        .eq('id', accountId)
        .select()
        .single();
      if (error) throw error;
      return data as LinkedAccount;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [QUERY_KEY, user?.id] });
    },
  });

  const linkedPlatforms = new Set(linkedAccounts.map(a => a.platform));

  return {
    linkedAccounts,
    linkedPlatforms,
    isLoading,
    linkAccount: linkAccountMutation.mutateAsync,
    isLinking: linkAccountMutation.isPending,
    unlinkAccount: unlinkAccountMutation.mutateAsync,
    isUnlinking: unlinkAccountMutation.isPending,
    updateAccount: updateAccountMutation.mutateAsync,
    isUpdating: updateAccountMutation.isPending,
  };
}
