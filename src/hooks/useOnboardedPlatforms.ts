import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { type ServiceCategory } from '@/lib/platformConstants';

export interface OnboardedPlatform {
  id: string;
  name: string;
  category: ServiceCategory;
  logoUrl: string | null;
  webUrl: string | null;
  androidUrl: string | null;
  iosUrl: string | null;
  steamUrl: string | null;
  playstationUrl: string | null;
  xboxUrl: string | null;
  oculusUrl: string | null;
  nintendoUrl: string | null;
}

export function useOnboardedPlatforms() {
  const { data: platforms = [], isLoading, error } = useQuery({
    queryKey: ['onboarded_platforms'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('services')
        .select(`
          id,
          name,
          category,
          logo_url,
          web_url,
          android_url,
          ios_url,
          steam_url,
          playstation_url,
          xbox_url,
          oculus_url,
          nintendo_url
        `)
        .eq('verified', true)
        .order('name', { ascending: true });

      if (error) {
        console.error('Error fetching onboarded platforms:', error.message);
        throw error;
      }

      return (data || []).map(row => ({
        id: row.id,
        name: row.name,
        category: row.category as ServiceCategory,
        logoUrl: row.logo_url,
        webUrl: row.web_url,
        androidUrl: row.android_url,
        iosUrl: row.ios_url,
        steamUrl: row.steam_url,
        playstationUrl: row.playstation_url,
        xboxUrl: row.xbox_url,
        oculusUrl: row.oculus_url,
        nintendoUrl: row.nintendo_url,
      })) as OnboardedPlatform[];
    },
    staleTime: 1000 * 60 * 10, // 10 minutes
  });

  return { platforms, isLoading, error };
}
