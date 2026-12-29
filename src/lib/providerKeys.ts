import { supabase } from '@/lib/supabase';

export type ProviderKeyKind = 'service' | 'network';

/**
 * API keys by service or network id. The keys are not in the public rows: the database returns
 * only the caller's own (or all of them to an admin).
 */
export async function fetchProviderKeys(): Promise<Map<string, string>> {
  const { data, error } = await supabase.rpc('get_provider_keys');
  if (error) {
    console.error('Could not load API keys:', error.message);
    return new Map();
  }
  return new Map((data || []).map((k: { owner_id: string; api_key: string }) => [k.owner_id, k.api_key]));
}

/** Makes a new key on the server and returns it. The old key stops working at once. */
export async function replaceProviderKey(kind: ProviderKeyKind, id: string): Promise<string> {
  const { data, error } = await supabase.rpc('replace_provider_key', { p_kind: kind, p_id: id });
  if (error) throw new Error(error.message);
  return data as string;
}
