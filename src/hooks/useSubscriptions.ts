import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/stores/useAuthStore';
import type { Interval } from '@/lib/checkout';
import { useLive } from '@/lib/liveSync';

export interface Subscription {
  id: string;
  user_id: string;
  merchant_id: string;
  service_id: string | null;
  network_id: string | null;
  merchant_name: string;
  merchant_logo: string | null;
  description: string | null;
  category: string;
  merchant_type: 'sp' | 'isp' | 'store';
  auto_renew: boolean;
  status: 'active' | 'past_due' | 'paused' | 'cancelled';
  billing_interval: Interval;
  /** Empty for payments made before subscriptions existed. Those can't be resumed. */
  session_id: string | null;
  last_payment_at: string | null;
  next_renewal_at: string;
  next_attempt_at: string | null;
  amount_nrt: number;
}

/** What to show for a subscription, in one place for every screen. */
export function subscriptionState(s: Subscription): { label: string; tone: 'good' | 'warn' | 'off'; date: string } {
  const on = (d: string) => new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  const paid = new Date(s.next_renewal_at).getTime() > Date.now();
  if (s.status === 'past_due') return { label: 'Payment failed', tone: 'warn', date: s.next_attempt_at ? `Next try ${on(s.next_attempt_at)}` : 'We try again soon' };
  if (s.status === 'active' && s.auto_renew) return { label: 'Active', tone: 'good', date: `Renews ${on(s.next_renewal_at)}` };
  if (paid) return { label: 'Ends soon', tone: 'warn', date: `Paid until ${on(s.next_renewal_at)}` };
  return { label: s.status === 'paused' ? 'Paused' : 'Ended', tone: 'off', date: `Ended ${on(s.next_renewal_at)}` };
}

/** view 'mine' is what I pay for; 'customers' is who pays me. */
export function useSubscriptions(view: 'mine' | 'customers' = 'mine') {
  const userId = useAuthStore((s) => s.user?.id);
  const [subscriptions, setSubscriptions] = useState<Subscription[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    if (!userId) { setSubscriptions([]); setLoading(false); return; }
    const { data, error: problem } = await supabase.from('user_subscriptions').select('*')
      .eq(view === 'mine' ? 'user_id' : 'merchant_id', userId).order('next_renewal_at', { ascending: true }).limit(500);
    setError(problem ? 'Your subscriptions could not be loaded.' : '');
    if (!problem) setSubscriptions((data ?? []).map((s) => ({ ...s, amount_nrt: Number(s.amount_nrt) })));
    setLoading(false);
  }, [userId, view]);

  useEffect(() => { setLoading(true); void refresh(); }, [refresh]);
  useLive(['user_subscriptions'], () => void refresh());

  const call = async (name: 'cancel_subscription' | 'resume_subscription', id: string) => {
    const { data, error: problem } = await supabase.rpc(name, { p_id: id });
    await refresh();
    if (problem) throw problem;
    return data as string;
  };

  return {
    subscriptions, loading, error, refresh,
    cancel: (id: string) => call('cancel_subscription', id),
    /** Returns 'paid' when a new period was paid now, or 'active' when nothing had to be paid. */
    resume: (id: string) => call('resume_subscription', id),
  };
}
