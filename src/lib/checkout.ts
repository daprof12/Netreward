import { supabase } from '@/lib/supabase';

export type Interval = 'week' | 'month' | 'year';

export interface Checkout {
  id: string;
  merchant_id: string;
  merchant_name: string;
  merchant_logo: string | null;
  amount_nrt: number;
  description: string | null;
  status: string;
  expires_at: string;
  success_url: string | null;
  cancel_url: string | null;
  is_subscription: boolean;
  billing_interval: Interval | null;
}

/** The session ID in a scanned code or link. Codes hold JSON, a payment link, or only the ID. */
export function readPaymentCode(text: string): string | null {
  let found = text.trim();
  try { found = String(JSON.parse(found)?.sessionId ?? ''); }
  catch { found = /[?&]session=([^&#]+)/.exec(found)?.[1] ?? found; }
  return /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(found) ? found : null;
}

export async function loadCheckout(id: string): Promise<Checkout | null> {
  const { data, error } = await supabase.rpc('get_checkout', { p_session_id: id });
  if (error) throw error;
  return data ? { ...data, amount_nrt: Number(data.amount_nrt) } : null;
}

/** Pays once. With autoRenew the buyer also agrees to the next payments. */
export async function payCheckout(checkout: Checkout, payerId: string, autoRenew: boolean) {
  if (checkout.is_subscription && autoRenew) {
    const { error } = await supabase.rpc('approve_subscription', { p_session_id: checkout.id });
    if (error) throw error;
  }
  const { error } = await supabase.rpc('process_scan2pay', { p_session_id: checkout.id, p_payer_id: payerId });
  if (error) throw error;
}

/** Same rule as the server: the 31st becomes the last day of a shorter month. */
export function nextRenewal(interval: Interval, from = new Date()) {
  const d = new Date(from);
  if (interval === 'week') { d.setDate(d.getDate() + 7); return d; }
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + (interval === 'year' ? 12 : 1));
  d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return d;
}
