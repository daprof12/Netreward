import { supabase } from '@/lib/supabase';

export interface CashAccount { id: string; name: string; currency: string; balance: number; counted: boolean; lowAt: number | null; last: string | null }
export interface Treasury {
  rate: number; days: number; unit: 'day' | 'week' | 'month'; since: string | null;
  reserve: { nrt: number; lowAt: number | null; updated: string } | null;
  due: { waitlist: number; prizes: number; creators: number };
  held: { wallets: number; unclaimed: number; campaigns: number; trades: number; withdrawals: number };
  accounts: CashAccount[];
  cash: { currency: string; have: number; accounts: number; waiting: number; requests: number; since: string | null; usd: number | null }[];
  waiting: { count: number; nrt: number; since: string | null };
  series: { at: string; in: number; out: number }[];
  sources: { source: string; nrt: number; count: number }[];
  spent30: number; approvers: string[]; mint: string | null;
}
export interface Movement { id: number; at: string; account: string | null; account_name: string; currency: string; change: number; balance: number | null; source: string; reason: string | null; by_name: string | null }
export interface Payout { id: string; who: string | null; mail: string | null; nrt: number; fiat: number | null; fee: number | null; currency: string; crypto: boolean; to: string | null; status: string; at: string; done: string | null; proof: string | null; by: string | null }
export type PayoutFilter = 'waiting' | 'paid' | 'refused' | null;

/** Why a balance changed. The keys come from treasury_source() in security-fixes/39_treasury.sql. */
export const SOURCES: Record<string, string> = {
  purchase: 'NRT bought in the app', waitlist: 'Waitlist purchase', creator: 'Creator paid', prize: 'Leaderboard prize',
  withdrawal: 'Cash withdrawal paid', feature: 'Campaign featured', manual: 'Written down by an admin', other: 'Other change',
};

async function call<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(error.code === 'PGRST202' ? 'The treasury needs database script 39, which has not run yet.' : error.message);
  return data as T;
}
export const treasuryApi = {
  overview: (days: number) => call<Treasury>('admin_treasury_overview', { p_days: days }),
  payouts: (status: PayoutFilter, search: string, limit: number, offset: number) =>
    call<{ total: number; rows: Payout[] }>('admin_treasury_payouts', { p_status: status, p_search: search.trim().replace(/^wdr-/i, ''), p_limit: limit, p_offset: offset }),
  /** account: '' for everything, 'nrt' for the reserve, or the ID of a cash account */
  async movements(account: string, source: string, limit: number, offset: number) {
    let q = supabase.from('treasury_log').select('id,at,account,account_name,currency,change,balance,source,reason,by_name', { count: 'exact' }).order('at', { ascending: false }).order('id', { ascending: false }).range(offset, offset + limit - 1);
    if (account === 'nrt') q = q.is('account', null); else if (account) q = q.eq('account', account);
    if (source) q = q.eq('source', source);
    const { data, error, count } = await q;
    if (error) throw new Error(error.message);
    return { rows: data as Movement[], total: count ?? 0 };
  },
  changeReserve: (was: number, now: number, reason: string) => call<void>('admin_reserve_change', { p_was: was, p_new: now, p_reason: reason }),
  changeCash: (id: string, was: number, kind: 'in' | 'out' | 'set', amount: number, reason: string) => call<number>('admin_cash_change', { p_id: id, p_was: was, p_kind: kind, p_amount: amount, p_reason: reason }),
  addCash: (name: string, currency: string, balance: number, reason: string) => call<string>('admin_cash_add', { p_name: name, p_currency: currency, p_balance: balance, p_reason: reason }),
  settings: (id: string | null, lowAt: number | null, counted = true) => call<void>('admin_treasury_settings', { p_id: id, p_low_at: lowAt, p_counted: counted }),
};

export const message = (e: unknown) => (e as { message?: string })?.message || 'Something went wrong. Try again.';
export const nrt = (v: number) => {
  const n = Number(v), a = Math.abs(n);
  return `${n.toLocaleString('en-US', { maximumFractionDigits: a >= 1000 ? 0 : a >= 1 ? 2 : a >= 0.0001 ? 6 : 12 })} NRT`;
};
export const cash = (v: number, currency: string) => {
  try { return Number(v).toLocaleString('en-US', { style: 'currency', currency, currencyDisplay: 'code', maximumFractionDigits: 2, minimumFractionDigits: Number.isInteger(Number(v)) ? 0 : 2 }).replace(/\u00a0/g, ' '); }
  catch { return `${currency} ${Number(v).toLocaleString('en-US')}`; }
};
export const dollars = (v: number) => (v > 0 && v < 0.01 ? 'under $0.01' : Number(v).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: v >= 1000 ? 0 : 2 }));
export const amount = (m: { change: number; currency: string }) => (Number(m.change) > 0 ? '+' : '−') + (m.currency === 'NRT' ? nrt(Math.abs(m.change)) : cash(Math.abs(m.change), m.currency));
export const when = (d: string) => new Date(d).toLocaleString(undefined, { day: 'numeric', month: 'short', year: new Date(d).getFullYear() === new Date().getFullYear() ? undefined : 'numeric', hour: '2-digit', minute: '2-digit' });
export const daysAgo = (d: string) => { const n = Math.floor((Date.now() - +new Date(d)) / 864e5); return n < 1 ? 'today' : n === 1 ? 'yesterday' : `${n.toLocaleString()} days ago`; };
/** "5 000,5" and "5,000.50" both work. Null when it is not a number from 0 up. */
export const readNumber = (s: string) => {
  let t = s.replace(/[\s\u00a0']/g, '');
  if (/^\d{1,3}(,\d{3})+(\.\d*)?$/.test(t)) t = t.replace(/,/g, ''); else if (/^\d*,\d+$/.test(t)) t = t.replace(',', '.');
  return /^\d+(\.\d*)?$|^\.\d+$/.test(t) ? Number(t) : null;
};

/** Saves a table as a file for a spreadsheet. A leading apostrophe stops text from running as a formula. */
export function saveTable(name: string, head: string[], rows: unknown[][]) {
  const cell = (v: unknown) => { let s = String(v ?? ''); if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };
  const url = URL.createObjectURL(new Blob(['\ufeff' + [head, ...rows].map(r => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' }));
  const a = document.createElement('a'); a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const ui = {
  card: 'bg-bg-card border border-glass-border rounded-2xl min-w-0',
  input: 'w-full min-h-11 bg-bg-secondary border border-glass-border rounded-xl px-3.5 text-sm outline-none focus:border-accent-primary',
  label: 'block text-xs font-bold text-text-secondary mb-1.5',
  soft: 'inline-flex items-center justify-center gap-2 min-h-11 px-4 rounded-xl border border-glass-border bg-bg-secondary text-sm font-bold hover:bg-glass-border disabled:opacity-50',
  strong: 'inline-flex items-center justify-center gap-2 min-h-11 px-5 rounded-xl bg-accent-primary text-white text-sm font-bold disabled:opacity-50',
  good: 'text-emerald-700 dark:text-emerald-400', warn: 'text-amber-800 dark:text-amber-400', bad: 'text-red-700 dark:text-red-400',
};
