import { readableText } from '@/lib/readableId';
import { supabase } from './supabase';

// Amounts a person earned, as opposed to deposits, refunds and payments.
export const EARNING_TYPES = ['reward', 'leaderboard_reward', 'referral_bonus'];

const cell = (v: unknown) => {
  let s = String(v ?? '');
  if (/^[=+@\t\r]/.test(s) || /^-[^0-9.]/.test(s)) s = "'" + s; // a spreadsheet must not run it as a formula
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};

/** Builds the CSV for one report from the user's own records in the given period. */
export async function buildReportCsv(type: string, userId: string, from: string, to: string): Promise<string> {
  const query = type === 'tax_summary'
    ? supabase.from('tax_deductions').select('created_at, gross_amount, tax_amount, net_amount, tax_rate_applied, tax_label, country_code')
    : supabase.from('transactions').select('created_at, tx_type, amount, status, description');
  let filtered = (query as any).eq('user_id', userId).gte('created_at', from).lt('created_at', to);
  if (type === 'earnings') filtered = filtered.in('tx_type', EARNING_TYPES);
  const { data, error } = await filtered.order('created_at');
  if (error) throw error;
  const columns = type === 'tax_summary'
    ? ['created_at', 'gross_amount', 'tax_amount', 'net_amount', 'tax_rate_applied', 'tax_label', 'country_code']
    : ['created_at', 'tx_type', 'amount', 'status', 'description'];
  return [columns.join(','), ...(data || []).map((row: any) => columns.map(c => cell(c === 'description' ? readableText(row[c]) : row[c])).join(','))].join('\r\n');
}
