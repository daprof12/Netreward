import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/lib/supabase';
import { getLinkableCampaigns, getReportingSettings } from '@/lib/partnerReporting';
import { getRoleKycStatus } from '@/lib/kycUtils';
import { useAuthStore } from '@/stores/useAuthStore';
import { useSecurityStore } from '@/stores/useSecurityStore';

export interface StartStep { title: string; text: string; to: string; done: boolean }
type Seller = { role: 'sp' | 'isp' | 'store'; items: { id: string }[]; campaigns: unknown[] };

/** Finished or closed is kept with the account, so the list does not come back on another device (the PIN is per device) or when something changes later. */
export const startIsOver = (user: { user_metadata?: Record<string, any> } | null | undefined, role: string) => !!user?.user_metadata?.start_over?.[role];
export async function endStart(role: string) {
  const { data } = await supabase.auth.getUser(); // fresh, so the mark of another role stays
  if (data.user && !startIsOver(data.user, role)) await supabase.auth.updateUser({ data: { start_over: { ...data.user.user_metadata?.start_over, [role]: true } } });
}

/** The first things to do, and which of them are done. Read from the real data, so nobody has to tick boxes. */
export function useGettingStarted(seller?: Seller): StartStep[] | null {
  const { user, profile } = useAuthStore();
  const hasPin = useSecurityStore((s) => s.hasPin);
  const kind = seller?.role === 'isp' ? 'network' : 'service';
  const first = seller?.items[0]?.id;

  const { data } = useQuery({
    queryKey: ['getting_started', user?.id, seller?.role ?? 'user', first],
    enabled: !!user,
    staleTime: 30_000,
    queryFn: async () => {
      if (seller) return { joined: false, earned: false, linked: false, reporting: first ? (await getReportingSettings(kind, first)).has_secret : false };
      const [{ data: rows, error }, partners] = await Promise.all([
        supabase.from('user_campaigns').select('nrt_earned').eq('user_id', user!.id),
        getLinkableCampaigns(),
      ]);
      if (error) throw error;
      return { joined: rows.length > 0, earned: rows.some((r) => Number(r.nrt_earned) > 0), linked: partners.some((p) => p.link_id), reporting: false };
    },
  });
  if (!data) return null;

  if (!seller) return [
    { title: 'Join a campaign', text: 'Pick one from a service, game or internet provider you already use.', to: '/campaigns', done: data.joined },
    { title: 'Connect your account', text: 'Tap Authenticate on the campaign and sign in at your provider once, so your use counts.', to: '/campaigns', done: data.linked || data.earned },
    { title: 'Use it as you always do', text: 'Your provider reports your use and NRT arrives by itself.', to: '/devices', done: data.earned },
    { title: 'Protect your wallet', text: 'Set a PIN. We ask for it when you open the app and when you pay.', to: '/settings/security', done: hasPin },
  ];
  const isp = seller.role === 'isp';
  return [
    { title: isp ? 'Add your network' : 'Add your service', text: 'Its name, category and where customers can find it.', to: isp ? '/campaigns/create-network' : seller.role === 'store' ? '/campaigns/create-store-service' : '/campaigns/create-service', done: !!first },
    { title: 'Verify your business', text: 'Customers see that you are who you say you are.', to: '/settings/kyc', done: getRoleKycStatus(profile, seller.role) === 'verified' },
    { title: 'Report usage from your server', text: 'Create a signing secret and send how much customers use.', to: first ? `/campaigns/edit-${kind}/${first}` : '/documentation/sdk', done: data.reporting },
    { title: 'Launch a campaign', text: 'Set a budget. Customers earn from it when they use you.', to: seller.role === 'isp' ? '/campaigns/create-isp-campaign' : seller.role === 'store' ? '/campaigns/create-store' : '/campaigns/create-campaign', done: seller.campaigns.length > 0 },
  ];
}
