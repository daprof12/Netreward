/**
 * adminApi.ts — Centralized Admin Data Layer
 * 
 * All admin CRUD operations go through this module.
 */
import { supabase } from '@/lib/supabase';
import { loadAll } from '@/lib/adminList';
import { fetchProviderKeys } from '@/lib/providerKeys';

// ── Type Mappers ─────────────────────────────────────────────────────────────

export interface DbExchanger {
  id: string;
  name: string;
  email: string | null;
  country: string;
  volume_24h: number;
  rating: number;
  trading_limit: number;
  status: 'verified' | 'pending' | 'suspended';
  logo_url: string | null;
  website_url: string | null;
  description: string | null;
  badge: string | null;
  badge_color: string | null;
  created_at: string;
}

export interface DbProcessingFee {
  id: string;
  fee_name: string;
  calc_type: 'flat' | 'percent';
  value: number;
  is_active: boolean;
  updated_at: string;
}

export interface DbPaymentGateway {
  id: string;
  name: string;
  gateway_type: string;
  status: 'active' | 'coming_soon' | 'disabled';
  fees: string | null;
  description: string | null;
  country: string;
  config: Record<string, unknown>;
  created_at: string;
}

export interface DbFeatureFlag {
  id: string;
  feature_key: string;
  display_name: string;
  description: string | null;
  is_enabled: boolean;
  restricted_countries: string[];
  restricted_roles: string[];
  config: Record<string, unknown>;
  updated_by: string | null;
  updated_at: string;
}

// ── Exchangers ───────────────────────────────────────────────────────────────

export const exchangerApi = {
  async fetchAll() {
    const { data, error } = await supabase
      .from('exchangers')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data as DbExchanger[];
  },

  async create(exchanger: Omit<DbExchanger, 'id' | 'created_at'>) {
    const { data, error } = await supabase
      .from('exchangers')
      .insert(exchanger)
      .select()
      .single();
    if (error) throw error;
    return data as DbExchanger;
  },

  async update(id: string, updates: Partial<DbExchanger>) {
    const { data, error } = await supabase
      .from('exchangers')
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return data as DbExchanger;
  },

  async delete(id: string) {
    const { error } = await supabase.from('exchangers').delete().eq('id', id);
    if (error) throw error;
  },
};

// ── Users (Admin view) ──────────────────────────────────────────────────────

export const adminUserApi = {
  async fetchAll() {
    const { data, error } = await supabase
      .from('users')
      .select(`
        *,
        wallets (nrt_balance),
        kyc_submissions (status, logo_url, business_name)
      `)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data;
  },

};

// ── Transactions ────────────────────────────────────────────────────────────

export const adminTransactionApi = {
  async fetchAll(filters?: { country?: string; type?: string; status?: string }) {
    let query = supabase
      .from('transactions')
      .select('*, wallets!inner(users!inner(email, display_name, country))')
      .order('created_at', { ascending: false })
      .limit(500);

    if (filters?.country) query = query.eq('wallets.users.country', filters.country);
    if (filters?.type) query = query.eq('tx_type', filters.type);
    if (filters?.status) query = query.eq('status', filters.status);

    const { data, error } = await query;
    if (error) throw error;
    return data;
  },

};

// ── Campaigns ───────────────────────────────────────────────────────────────

export const adminCampaignApi = {
  async fetchAll() {
    const { data, error } = await supabase
      .from('campaigns')
      .select(`
        *,
        sp_profiles!sp_id (company_name, logo_url, users (display_name)),
        isp_profiles!isp_id (isp_name, logo_url, users (display_name)),
        services!service_id (name, logo_url),
        networks!network_id (name),
        store_profiles!store_id (store_name)
      `)
      .order('created_at', { ascending: false });
    if (error) throw error;
    
    // Normalize creator info for the admin UI
    return (data || []).map(camp => {
      const spName = camp.sp_profiles?.company_name === 'Alpha SP' ? (camp.sp_profiles?.users as any)?.display_name : camp.sp_profiles?.company_name;
      const ispName = camp.isp_profiles?.isp_name === 'Alpha ISP' ? (camp.isp_profiles?.users as any)?.display_name : camp.isp_profiles?.isp_name;

      return {
        ...camp,
        creator_name: spName || ispName || (camp.store_profiles as any)?.store_name || 'System',
        creator_logo: camp.sp_profiles?.logo_url || camp.isp_profiles?.logo_url || null,
        service_name: camp.services?.name || camp.networks?.name || 'N/A',
        is_combined: !!(camp.services?.name && camp.networks?.name),
        display_service: [camp.services?.name, camp.networks?.name].filter(Boolean).join(' / ')
      };
    });
  },

  async updateCampaign(id: string, updates: Record<string, unknown>) {
    const { data, error } = await supabase.from('campaigns').update(updates).eq('id', id).select('id');
    if (error) throw error;
    if (!data?.length) throw new Error('Nothing was changed. Refresh the page and try again.');
  },

  async stopCampaign(id: string) {
    // Fetch campaign to find the owner
    const { data: campaign, error: fetchError } = await supabase
      .from('campaigns')
      .select('sp_id, isp_id, sp_profiles!sp_id(user_id), isp_profiles!isp_id(user_id), store_profiles!store_id(user_id)')
      .eq('id', id)
      .single();
    if (fetchError) throw fetchError;

    const ownerId = (campaign.sp_profiles as any)?.user_id || (campaign.isp_profiles as any)?.user_id || (campaign.store_profiles as any)?.user_id;
    if (!ownerId) throw new Error('Could not determine campaign owner');

    const { data, error } = await supabase.rpc('stop_campaign_with_refund', {
      p_campaign_id: id,
      p_user_id: ownerId
    });
    if (error) throw error;
    if (data?.status === 'error') throw new Error(data.message);
    return data;
  },

  async deleteCampaign(id: string) {
    // Fetch campaign to find the owner and check if refund needed
    const { data: campaign, error: fetchError } = await supabase
      .from('campaigns')
      .select('status, sp_id, isp_id, sp_profiles!sp_id(user_id), isp_profiles!isp_id(user_id), store_profiles!store_id(user_id)')
      .eq('id', id)
      .single();

    if (fetchError) throw fetchError;

    // Refund remaining balance to the campaign owner before deleting
    if (campaign && campaign.status !== 'completed' && campaign.status !== 'canceled') {
      const ownerId = (campaign.sp_profiles as any)?.user_id || (campaign.isp_profiles as any)?.user_id || (campaign.store_profiles as any)?.user_id;
      if (!ownerId) throw new Error('Could not determine who to refund');
      {
        const { data, error: rpcError } = await supabase.rpc('cancel_campaign_with_refund', {
          p_campaign_id: id,
          p_user_id: ownerId
        });
        if (rpcError) throw rpcError;
        if (data?.status === 'error') throw new Error(data.message);
      }
    }

    const { data, error } = await supabase.from('campaigns').delete().eq('id', id).select('id');
    if (error) throw error;
    if (!data?.length) throw new Error('Nothing was changed. Refresh the page and try again.');
  },
};

// ── Services (SP) ───────────────────────────────────────────────────────────

export const adminServiceApi = {
  async fetchAll() {
    const data = await loadAll<any>((from, to) => supabase
      .from('services')
      .select(`
        *,
        sp_profiles!sp_id (
          company_name, 
          logo_url,
          users (country, display_name)
        )
      `)
      .order('created_at', { ascending: false }).range(from, to));

    // Read store names separately: older databases have no store_id on services.
    const storeIds = [...new Set((data || []).map(s => s.store_id).filter(Boolean))];
    const { data: stores } = storeIds.length
      ? await supabase.from('store_profiles').select('id, store_name').in('id', storeIds)
      : { data: [] as { id: string; store_name: string }[] };
    const storeNames = new Map((stores || []).map(s => [s.id, s.store_name]));

    const keys = await fetchProviderKeys();
    return (data || []).map(s => {
      const spName = s.sp_profiles?.company_name === 'Alpha SP' ? (s.sp_profiles?.users as any)?.display_name : s.sp_profiles?.company_name;
      return {
        ...s,
        api_key: keys.get(s.id) ?? null,
        provider_name: spName || storeNames.get(s.store_id) || 'Unknown provider',
        country: s.country || (s.sp_profiles?.users as any)?.country || 'Global'
      };
    });
  },
};

// ── Networks (ISP) ──────────────────────────────────────────────────────────

export const adminNetworkApi = {
  async fetchAll() {
    const data = await loadAll<any>((from, to) => supabase
      .from('networks')
      .select(`
        *,
        isp_profiles!isp_id (
          isp_name, 
          logo_url,
          users (country, display_name)
        )
      `)
      .order('created_at', { ascending: false }).range(from, to));

    const keys = await fetchProviderKeys();
    return (data || []).map(n => {
      const ispName = n.isp_profiles?.isp_name === 'Alpha ISP' ? (n.isp_profiles?.users as any)?.display_name : n.isp_profiles?.isp_name;
      return {
        ...n,
        api_key: keys.get(n.id) ?? null,
        provider_name: ispName || 'Unknown ISP',
        country: n.country || (n.isp_profiles?.users as any)?.country || 'Global'
      };
    });
  },
};

// ── KYC ─────────────────────────────────────────────────────────────────────

export const adminKycApi = {
  async fetchAll() {
    const { data, error } = await supabase
      .from('kyc_submissions')
      .select('*, users!user_id (email, display_name, role, country)')
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data;
  },

  async updateStatus(id: string, status: string, reviewedBy: string) {
    const { error } = await supabase
      .from('kyc_submissions')
      .update({ status, reviewed_by: reviewedBy, reviewed_at: new Date().toISOString() })
      .eq('id', id);
    if (error) throw error;
  },
};

// ── Support Tickets ─────────────────────────────────────────────────────────

export const adminSupportApi = {
  async fetchAll() {
    const { data, error } = await supabase
      .from('support_tickets')
      .select('*, users!user_id (email, display_name)')
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data;
  },

  async updateTicket(id: string, updates: Record<string, unknown>) {
    const { error } = await supabase.from('support_tickets').update(updates).eq('id', id);
    if (error) throw error;
  },
};

// ── Dashboard Aggregation ───────────────────────────────────────────────────

export type MoneyKind = 'bought' | 'checkout' | 'withdrawn' | 'users' | 'partners' | 'bonuses' | 'fees';
export interface AdminMoney {
  rate: number; unit: 'hour' | 'day' | 'week' | 'month'; compared: boolean; noRate: string[];
  /** Accounts per country, whatever the filter. code is null when no country is known. */
  countries: { code: string | null; users: number }[];
  /** `before` is the period just before, in NRT (dollars for fees). */
  totals: Record<MoneyKind, { nrt: number; usd: number; count: number; before: number }>;
  series: ({ at: string } & Record<'bought' | 'checkout' | 'withdrawn' | 'users' | 'partners' | 'bonuses', number>)[];
  latest: { kind: 'bought' | 'checkout' | 'withdrawn'; id: string; at: string; nrt: number; fiat: number | null; cur: string | null; status: string; who: string | null; what: string }[];
  topCampaigns: { id: string; title: string; nrt: number; people: number }[];
  topMerchants: { title: string; nrt: number; people: number }[];
  now: Record<'treasury' | 'wallets' | 'unclaimed' | 'budget' | 'spent' | 'running' | 'waitingNrt' | 'waiting' | 'subscriptions' | 'late' | 'monthlyNrt', number> & { waitingSince: string | null };
}

export const adminDashboardApi = {
  /** Payments, earnings and balances. Comes from security-fixes/30_admin_money.sql. */
  async fetchMoney(days: number | null, country: string | null) {
    const { data, error } = await supabase.rpc('admin_money', { p_days: days, p_country: country });
    if (error) throw error;
    return data as AdminMoney;
  },

  /** Everything on the dashboard, for one country (or all) and period. days = null means all time. */
  async fetchOverview(days: number | null, country: string | null) {
    const { data, error } = await supabase.rpc('admin_overview', { p_days: days, p_country: country });
    if (error) throw error;
    return data as {
      totalUsers: number; activeCampaigns: number; activeDevices: number; openDisputes: number; unit: 'hour' | 'day' | 'month';
      roles: { name: string; value: number }[];
      activity: { at: string; txns: number; nrt: number }[];
    };
  },

  async fetchRecentActivity(limit = 10) {
    const { data, error } = await supabase
      .from('system_audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) throw error;
    return data;
  }
};
