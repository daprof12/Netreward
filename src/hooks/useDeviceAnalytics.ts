import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/stores/useAuthStore';

export type TimeFilter = '24H' | '7D' | '1M' | 'ALL';

export interface UserDeviceStat {
  time_label: string;
  data_gb: number;
  nrt_earned: number;
}

export interface DeviceAppUsage {
  campaign_id: string;
  app_name: string;
  service_category: string;
  duration_seconds: number;
  total_data_gb: number;
  gb_up: number;
  gb_down: number;
  nrt_earned: number;
  status: string;
}

/** Use and earnings over time: of one device, or of everything the person used, also on devices they removed. */
export function useUserDeviceStats(timeFilter: TimeFilter, deviceId?: string) {
  const { user } = useAuthStore();

  return useQuery({
    queryKey: ['user_device_stats', user?.id, timeFilter, deviceId],
    queryFn: async () => {
      if (!user) return { chartData: [], summary: { totalData: 0, totalNrt: 0 } };

      const { data, error } = deviceId
        ? await supabase.rpc('get_device_chart', { p_device_id: deviceId, p_time_filter: timeFilter })
        : await supabase.rpc('get_user_device_stats', { p_user_id: user.id, p_time_filter: timeFilter });

      if (error) throw error;

      // Ensure we have an array
      const rawData = (data as any[]) || [];

      // Calculate summaries
      let totalData = 0;
      let totalNrt = 0;

      const chartData = rawData.map(d => {
        const data_gb = Number(d.data_gb || 0);
        const nrt_earned = Number(d.nrt_earned || 0);
        totalData += data_gb;
        totalNrt += nrt_earned;

        return {
          time: d.time_label,
          data: data_gb,
          nrt: nrt_earned
        };
      });

      return {
        chartData,
        summary: {
          totalData,
          totalNrt
        }
      };
    },
    enabled: !!user,
  });
}

export function useDeviceAppUsage(deviceId: string, timeFilter: TimeFilter = 'ALL') {
  const { user } = useAuthStore();

  return useQuery({
    queryKey: ['device_app_usage', deviceId, timeFilter],
    queryFn: async () => {
      if (!user || !deviceId) return [];

      const { data, error } = await supabase.rpc('get_device_usage', { p_time_filter: timeFilter, p_device_id: deviceId });
      if (error) throw error;
      return ((data as any[]) || []).map((d): DeviceAppUsage => ({
        campaign_id: d.campaign_id, app_name: d.app_name, service_category: d.category, status: d.status,
        duration_seconds: Number(d.duration_seconds), gb_up: Number(d.gb_up), gb_down: Number(d.gb_down),
        total_data_gb: Number(d.gb_up) + Number(d.gb_down), nrt_earned: Number(d.nrt_earned),
      }));
    },
    enabled: !!user && !!deviceId,
  });
}

/** Per-device aggregated stats (total data + NRT) for display in device list cards */
export interface DeviceSummary {
  device_id: string;
  total_data_gb: number;
  total_nrt_earned: number;
  session_count: number;
}

export function useDeviceSummaries(timeFilter: TimeFilter = 'ALL') {
  const { user } = useAuthStore();

  return useQuery({
    queryKey: ['device_summaries', user?.id, timeFilter],
    queryFn: async () => {
      if (!user) return {};

      const { data, error } = await supabase.rpc('get_device_usage', { p_time_filter: timeFilter });
      if (error) throw error;
      const map: Record<string, DeviceSummary> = {};
      for (const d of (data as any[]) || []) {
        const m = (map[d.device_id] ??= { device_id: d.device_id, total_data_gb: 0, total_nrt_earned: 0, session_count: 0 });
        m.total_data_gb += Number(d.gb_up) + Number(d.gb_down);
        m.total_nrt_earned += Number(d.nrt_earned);
        m.session_count += Number(d.sessions);
      }
      return map;
    },
    enabled: !!user,
  });
}

/** Fetch a single device's details by ID */
export function useDeviceById(deviceId: string) {
  const { user } = useAuthStore();

  return useQuery({
    queryKey: ['device', deviceId],
    queryFn: async () => {
      if (!user || !deviceId) return null;

      const { data, error } = await supabase
        .from('devices')
        .select('*')
        .eq('id', deviceId)
        .maybeSingle();

      if (error) throw error;
      return data;
    },
    enabled: !!user && !!deviceId,
  });
}
