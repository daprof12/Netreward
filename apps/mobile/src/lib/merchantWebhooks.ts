import { supabase } from '@/lib/supabase';
import type { ProviderKeyKind } from '@/lib/providerKeys';

export interface WebhookDelivery {
  id: string;
  event: string;
  session_id: string | null;
  status: 'pending' | 'delivered' | 'failed';
  attempts: number;
  response_status: number | null;
  error: string | null;
  created_at: string;
  finished_at: string | null;
  next_attempt_at: string | null;
}
export interface MerchantWebhook { url: string | null; secret_created_at: string | null; deliveries: WebhookDelivery[] }

async function call<T>(name: string, kind: ProviderKeyKind, id: string, more: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.rpc(name, { p_kind: kind, p_id: id, ...more });
  if (error) throw new Error(error.message);
  return data as T;
}

export const getMerchantWebhook = (kind: ProviderKeyKind, id: string) => call<MerchantWebhook>('get_merchant_webhook', kind, id);
/** Returns the signing secret the first time an address is saved, and never again. An empty address removes it. */
export const setMerchantWebhook = (kind: ProviderKeyKind, id: string, url: string) =>
  call<string | null>('set_merchant_webhook', kind, id, { p_url: url });
export const createWebhookSecret = (kind: ProviderKeyKind, id: string) => call<string>('create_webhook_secret', kind, id);
/** Returns the ID of the test in the delivery log. */
export const sendTestWebhook = (kind: ProviderKeyKind, id: string) => call<string>('send_test_webhook', kind, id);
