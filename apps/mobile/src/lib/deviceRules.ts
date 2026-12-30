import { supabase } from '@/lib/supabase';

/** What devices that are not a normal phone or computer may earn. Admins set it on the Devices page. */
export interface DeviceRules {
  /** Part of what a real device earns, 0 to 100. */
  virtual_percent: number; check_percent: number;
  virtual_identity: boolean; virtual_partner_only: boolean; virtual_gb_per_day: number; virtual_games: boolean;
}
export async function getDeviceRules(): Promise<DeviceRules> {
  const { data, error } = await supabase.rpc('device_rules');
  if (error) throw error;
  return data as DeviceRules;
}
/** For the owner of a device: the short badge and what it takes to earn. */
export const virtualBadge = (r?: DeviceRules) => (r && r.virtual_percent > 0 ? `Virtual, earns ${r.virtual_percent}%` : 'Virtual, does not earn');
export function virtualHelp(r?: DeviceRules) {
  if (!r || r.virtual_percent <= 0) return 'Use a real phone or computer to earn. Is this wrong? Write to support.';
  const needs = [r.virtual_identity && 'you verified your identity', r.virtual_partner_only && 'the partner reports the use'].filter(Boolean).join(' and ');
  return `It earns ${r.virtual_percent}% of what a real device earns${needs ? `, if ${needs}` : ''}. The limit is ${r.virtual_gb_per_day} GB a day. Is this wrong? Write to support.`;
}
