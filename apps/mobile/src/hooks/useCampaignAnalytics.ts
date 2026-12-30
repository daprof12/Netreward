import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';

// v1.0.1 - Fixed column mapping
export interface CampaignParticipant {
  user_id: string;
  email: string;
  device_name: string;
  device_type: string;
  country: string;
  data_consumed_gb: number;
  nrt_earned: number;
  status: string;
}

export interface ChartData {
  date: string;
  nrt: number;
  users: number;
}

export function useCampaignAnalytics(campaignId: string, days: number = 7) {
  return useQuery({
    queryKey: ['campaign_analytics', campaignId, days],
    queryFn: async () => {
      if (!campaignId) return { participants: [], chartData: [], totalUsers: 0 };

      // 1. Fetch participants (with explicit join to avoid 400)
      const { data: enrollments, error: enrollError } = await supabase
        .from('user_campaigns')
        .select(`
          user_id,
          data_consumed_gb,
          nrt_earned,
          unclaimed_nrt,
          status,
          users (
            email,
            display_name
          )
        `)
        .eq('campaign_id', campaignId);

      if (enrollError) {
        console.error('Error fetching enrollments for analytics:', enrollError);
        // If join fails, try a simple select
        const { data: simpleEnrollments } = await supabase
          .from('user_campaigns')
          .select('*')
          .eq('campaign_id', campaignId);
        
        if (!simpleEnrollments) return { participants: [], chartData: [], totalUsers: 0 };
        // We'll proceed with limited user info if join fails
        return { participants: (simpleEnrollments || []).map(en => ({
          user_id: en.user_id,
          email: 'Participant',
          device_name: 'Device',
          device_type: 'phone',
          country: 'Unknown',
          data_consumed_gb: Number(en.data_consumed_gb || 0),
          nrt_earned: Number(en.nrt_earned || 0),
          status: en.status
        })), chartData: [], totalUsers: simpleEnrollments.length };
      }

      const participants = await Promise.all((enrollments || []).map(async (en: any) => {
        const { data: devices } = await supabase
          .from('devices')
          .select('device_name, device_type, country, status, updated_at, created_at')
          .eq('user_id', en.user_id)
          .limit(1);

        const device = devices?.[0] || { device_name: 'Unknown Device', device_type: 'phone', country: 'Unknown', status: 'offline', updated_at: null, created_at: null };

        let deviceStatus = 'offline';
        if (device.status !== 'offline' && device.status !== 'disconnected') {
          const timeStr = device.updated_at || device.created_at;
          if (timeStr) {
            const diffMin = (Date.now() - new Date(timeStr).getTime()) / 60000;
            if (diffMin < 5) {
              deviceStatus = 'active';
            } else if (diffMin < 15) {
              deviceStatus = 'idle';
            }
          }
        }

        return {
          user_id: en.user_id,
          email: (en.users as any)?.display_name || (en.users as any)?.email || 'Unknown',
          device_name: device.device_name,
          device_type: device.device_type,
          country: device.country,
          data_consumed_gb: Number(en.data_consumed_gb || 0),
          nrt_earned: Number(en.nrt_earned || 0),
          status: deviceStatus
        } as CampaignParticipant;
      }));

      // Totals per day, added up in the database.
      const { data: daily, error: dailyError } = await supabase.rpc('get_campaign_daily', { p_campaign_id: campaignId, p_days: days });
      if (dailyError) throw dailyError;
      const chartData: ChartData[] = ((daily as any[]) || []).map(d => ({
        date: new Date(d.day + 'T00:00:00').toLocaleDateString(undefined, days > 7 ? { month: 'short', day: 'numeric' } : { weekday: 'short' }),
        nrt: Number(d.nrt),
        users: Number(d.users),
      }));

      return {
        participants,
        chartData,
        totalUsers: participants.length
      };
    },
    enabled: !!campaignId,
    staleTime: 1000 * 60 * 5,
  });
}
