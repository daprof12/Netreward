import { supabase } from '@/lib/supabase';

const parse = (v: unknown) => { try { return typeof v === 'string' ? JSON.parse(v) : v ?? {}; } catch { return {}; } };
const KEYS = ['token_config', 'token_frozen', 'nrt_mint_address', 'nrt_metadata_uri', 'nrt_logo_url'];
export interface TokenSettings { price: number | null; priceSince: string | null; frozen: boolean; mint: string; uri: string; logo: string }

export async function readTokenSettings(): Promise<TokenSettings> {
  const { data, error } = await supabase.from('kv_settings').select('key, value').in('key', KEYS);
  if (error) throw error;
  const v = Object.fromEntries((data ?? []).map(r => [r.key, r.value])), t = parse(v.token_config);
  return { price: Number(t.currentValue) || null, priceSince: t.lastUpdate ?? null, frozen: String(v.token_frozen) === 'true', mint: v.nrt_mint_address || '', uri: v.nrt_metadata_uri || '', logo: v.nrt_logo_url || '' };
}
export async function saveSettings(values: Record<string, string>, category = 'token') {
  const at = new Date().toISOString();
  const { data, error } = await supabase.from('kv_settings').upsert(Object.entries(values).map(([key, value]) => ({ key, value, category, updated_at: at })), { onConflict: 'key' }).select('key');
  if (error) throw error;
  if ((data?.length ?? 0) < Object.keys(values).length) throw new Error('Nothing was saved. Refresh the page and try again.');
}
/** Two settings hold the price. Both change in one step, so they can never differ. */
export async function savePrice(price: number) {
  const { data, error } = await supabase.from('kv_settings').select('key, value').in('key', ['token_config', 'reward_config']);
  if (error) throw error;
  const old = Object.fromEntries((data ?? []).map(r => [r.key, parse(r.value)])), at = new Date().toISOString();
  const { error: failed } = await supabase.from('kv_settings').upsert([
    { key: 'token_config', value: JSON.stringify({ ...old.token_config, currentValue: price, lastUpdate: at }), category: 'token', updated_at: at },
    { key: 'reward_config', value: JSON.stringify({ ...old.reward_config, nrtUsdValue: price }), category: 'rewards', updated_at: at },
  ], { onConflict: 'key' });
  if (failed) throw failed;
}

export interface TokenDetails { name: string; symbol: string; about: string; website: string }
/** The small file that wallets such as Phantom read to show name and logo. */
export const detailsFile = (d: TokenDetails, logo: string) => JSON.stringify({
  name: d.name, symbol: d.symbol, description: d.about, image: logo,
  attributes: [{ trait_type: 'Standard', value: 'Token-2022' }, { trait_type: 'Utility', value: 'Connectivity Rewards' }],
  properties: { files: [{ uri: logo, type: `image/${(logo.split('?')[0].split('.').pop() || 'png').replace('jpg', 'jpeg').replace('svg', 'svg+xml')}` }], category: 'image', ...(d.website && { links: { website: d.website } }) },
}, null, 2);
async function put(path: string, body: Blob, type: string) {
  const { error } = await supabase.storage.from('assets').upload(path, body, { upsert: true, contentType: type });
  if (error) throw error;
  return supabase.storage.from('assets').getPublicUrl(path).data.publicUrl;
}
export async function uploadLogo(file: File) {
  const ext = ({ 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/svg+xml': 'svg' } as Record<string, string>)[file.type];
  if (!ext) throw new Error('Choose a PNG, JPG, WebP or SVG picture.');
  if (file.size > 2 * 1024 * 1024) throw new Error('The logo must be smaller than 2 MB.');
  const url = await put(`nrt-logo.${ext}`, file, file.type);
  await saveSettings({ nrt_logo_url: url });
  return url;
}
export async function publishDetails(d: TokenDetails, logo: string) {
  const url = await put('nrt-metadata.json', new Blob([detailsFile(d, logo)], { type: 'application/json' }), 'application/json');
  await saveSettings({ nrt_metadata_uri: url });
  return url;
}
