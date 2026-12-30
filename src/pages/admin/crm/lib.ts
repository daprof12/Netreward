import { supabase } from '@/lib/supabase';
import { useToastStore } from '@/stores/useToastStore';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Brief, Design } from './studio/design';

export const KINDS: Record<string, string> = { service: 'Service', provider: 'Internet provider', store: 'Store', creator: 'Creator', member: 'Member', team: 'Admin team' };
export const STAGES: [key: string, label: string, help: string][] = [
  ['new', 'New', 'Nobody has written or called yet'], ['contacted', 'Contacted', 'First message or call is out'], ['talking', 'In talks', 'They answered'],
  ['offer', 'Offer', 'They have a proposal'], ['setup', 'Setting up', 'Account and first campaign'], ['won', 'Won', 'Active on NetReward'], ['lost', 'Lost', 'Not now'],
];
export const stageName = (s: string) => STAGES.find((x) => x[0] === s)?.[1] ?? s;
/** How likely a deal at this stage is to be won. Used for the expected value of the pipeline. */
export const CHANCE: Record<string, number> = { new: 0.05, contacted: 0.1, talking: 0.3, offer: 0.5, setup: 0.8, won: 1, lost: 0 };
export const SOURCES: Record<string, string> = { manual: 'Added by hand', import: 'File', website: 'Website form', social: 'Social post', member: 'NetReward account', referral: 'Recommendation', waitlist: 'Bought on the waitlist', exchanger: 'Exchanger' };
/** What people do in the app. The database decides who is in: crm_in_group. */
export const GROUPS: Record<string, string> = { lead: 'No account yet', account: 'Has an account', new: 'Joined in the last 30 days', away: 'Away for 30 days', rewards: 'Rewards not claimed', verified: 'Identity checked', not_verified: 'Identity not checked', joined: 'In a campaign', not_joined: 'In no campaign', has_campaign: 'Partner with a campaign', no_campaign: 'Partner without a campaign', exchanger: 'Exchanger', waitlist: 'Bought on the waitlist' };
/** The automatic emails of Security & System, Emails. `event` can start an automation. */
export const AUTOMATIC: { id: string; name: string; when: string; event: boolean }[] = [
  { id: 'signin', name: 'New sign-in', when: 'Somebody signs in from a new device', event: true }, { id: 'password', name: 'Password changed', when: 'The password changes', event: true },
  { id: 'address', name: 'Email address changed', when: 'The email address changes', event: true }, { id: 'second_step', name: 'Authenticator app', when: 'An authenticator app is added or removed', event: true },
  { id: 'bank', name: 'Bank account added', when: 'A bank account is added or changed', event: true }, { id: 'withdrawal_asked', name: 'Withdrawal requested', when: 'Somebody asks to withdraw', event: true },
  { id: 'withdrawal_sent', name: 'Withdrawal paid', when: 'A withdrawal is paid', event: true }, { id: 'withdrawal_back', name: 'Withdrawal not completed', when: 'A withdrawal is refused or fails', event: true },
  { id: 'bought', name: 'NRT bought', when: 'A purchase of NRT is confirmed', event: true }, { id: 'notice', name: 'Payments and trades', when: 'A payment, trade, identity check, support answer or campaign needs attention', event: true },
  { id: 'welcome', name: 'Welcome', when: 'A new account is confirmed', event: true }, { id: 'week', name: 'Your week', when: 'Once a week, if there is something to tell', event: false },
  { id: 'admin', name: 'Warning for admins', when: 'An attack or a serious error is found', event: false }, { id: 'admin_day', name: 'Work waiting for admins', when: 'Once a day, if work is waiting', event: false },
];
export type Purpose = 'news' | 'account';
export const NETWORKS: { id: string; label: string; short: string; auto: boolean; limit: number; needs: string[] }[] = [
  { id: 'instagram', label: 'Instagram', short: 'IG', auto: true, limit: 2200, needs: ['META_APP_ID', 'META_APP_SECRET'] }, { id: 'facebook', label: 'Facebook page', short: 'FB', auto: true, limit: 5000, needs: ['META_APP_ID', 'META_APP_SECRET'] },
  { id: 'linkedin', label: 'LinkedIn page', short: 'in', auto: true, limit: 3000, needs: ['LINKEDIN_CLIENT_ID', 'LINKEDIN_CLIENT_SECRET'] }, { id: 'x', label: 'X', short: 'X', auto: true, limit: 280, needs: ['X_CLIENT_ID', 'X_CLIENT_SECRET'] },
  { id: 'telegram', label: 'Telegram channel', short: 'TG', auto: true, limit: 1024, needs: ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHANNEL'] }, { id: 'tiktok', label: 'TikTok', short: 'TT', auto: false, limit: 2200, needs: [] }, { id: 'youtube', label: 'YouTube', short: 'YT', auto: false, limit: 5000, needs: [] },
];
export const network = (id: string) => NETWORKS.find((n) => n.id === id);

export interface Lead { id: string; kind: string; stage: string; stage_since: string; company_name: string | null; contact_name: string | null; email: string | null; phone: string | null; country: string | null; score: number; value_usd: number; tags: string[]; source: string; link_id: string | null; user_id: string | null; email_ok: boolean; sms_ok: boolean; call_ok: boolean; consent_note: string | null; do_not_contact: boolean; last_contact_at: string | null; notes: string | null; lost_reason: string | null; created_at: string; }
export interface Activity { id: string; lead_id: string; kind: string; subject: string | null; body: string | null; outcome: string | null; due_at: string | null; done_at: string | null; created_at: string; crm_leads?: Lead; }
export interface Post { id: string; title: string; type: string; platforms: string[]; caption: string; brief: Brief | null; design: Design | null; media: string[]; media_kind: 'image' | 'video'; status: string; source: string; goal: string | null; audience: string | null; target: string; scheduled_at: string | null; published_at: string | null; canva_id: string | null; canva_url: string | null; created_at: string; crm_post_results?: Result[]; }
export interface Result { platform: string; status: string; url: string | null; error: string | null; views: number; likes: number; comments: number; shares: number; }
export interface Status { keys: Record<string, boolean>; accounts: { platform: string; handle: string | null; url: string | null; connected_at: string | null; expires_at: string | null; followers: number | null; last_error: string | null }[]; }

export const leadName = (l: Partial<Lead>) => l.company_name || l.contact_name || l.email || l.phone || 'Contact';
export const when = (s: string | null | undefined, time = false) => s ? new Date(s).toLocaleString(undefined, { day: 'numeric', month: 'short', ...(time ? { hour: '2-digit', minute: '2-digit' } : {}) }) : '';
export const ago = (s: string | null) => { if (!s) return 'never'; const d = Math.floor((Date.now() - +new Date(s)) / 864e5); return d < 1 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`; };
export const usd = (n: number) => `$${Number(n || 0).toLocaleString('en', { maximumFractionDigits: 0 })}`;
export const siteLink = (code: string) => `${location.protocol.startsWith('http') ? location.origin : 'https://app.netreward.online'}/go/${code}`;
export const errorText = (e: unknown) => (e as { message?: string })?.message || 'That did not work. Please try again.';
export const db = supabase as any; // eslint-disable-line -- the new CRM tables are not in the generated types

/** Reads something, and reads it again on demand. */
export function useLoad<T>(read: () => PromiseLike<{ data: T | null; error: unknown }>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null), [error, setError] = useState(''), turn = useRef(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const reload = useCallback(async () => { const t = ++turn.current; const r = await read(); if (t !== turn.current) return; if (r.error) setError(errorText(r.error)); else { setError(''); setData(r.data); } }, deps);
  useEffect(() => { void reload(); }, [reload]);
  return { data, error, reload, setData };
}
/** Runs a change, tells the person how it went, and says whether it worked. */
export async function act(run: () => PromiseLike<{ error: unknown } | void>, done?: string): Promise<boolean> {
  const { showToast } = useToastStore.getState();
  try { const r = await run(); if (r && r.error) throw r.error; if (done) showToast(done, 'success'); return true; } catch (e) { showToast(errorText(e), 'danger'); return false; }
}
/** Calls one of the CRM's server functions. Its own error message is passed on. */
export async function server<T = any>(fn: 'crm-ai' | 'crm-connect' | 'crm-worker', body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(fn, { body });
  if (error) { let m = ''; try { m = (await (error as { context?: Response }).context?.json())?.error; } catch { /* no readable answer */ } throw new Error(m || 'The server function is not available yet. It has to be put online first.'); }
  if (data?.error) throw new Error(data.error);
  return data as T;
}
export const inputCls = 'field';
export const labelCls = 'block text-xs font-bold text-text-secondary mb-1';
export const cardCls = 'bg-bg-card border border-glass-border rounded-2xl';

/** Ready texts have places that a person fills in. They must not go out as they are. */
export const unfinished = (text: string) => /\bwrite (here|the (reason|first step|second step) here)\b|\bname the service, what people do\b/i.test(text);
export const UNFINISHED = 'A part of the text still has to be written. Look for “Write here”.';
/** Words that promise what NetReward cannot promise. Shown as a warning before something goes out. */
export function claims(text: string, type = ''): string[] {
  const out: string[] = [], has = (r: RegExp) => r.test(text);
  if (unfinished(text)) out.push(UNFINISHED);
  if (has(/guarantee|risk[- ]free|no risk/i)) out.push('It promises something for certain.'); if (has(/\b(profit|passive income|get rich|make money fast|financial freedom|double your|to the moon|100x|10x)\b/i)) out.push('It talks about profit or getting rich.');
  if (has(/price (will|is going to) (rise|go up|increase)|before (the )?price (rises|goes up)/i)) out.push('It says that the price of NRT will rise.'); if (has(/\b\d[\d,.]*\s?(k|m|million|thousand)?\+?\s(users|members|partners|creators|people)\b/i)) out.push('It names a number of people. Use it only if you can show it.');
  if (has(/listed on|binance|coinbase|kraken/i)) out.push('It names an exchange. NRT is not on one yet.'); if (type === 'ad' && !has(/go up and down/i)) out.push('An ad needs the line “The price of NRT can go up and down.”');
  return out;
}
export const designText = (d: Design | null, b: Brief | null) => (d ? d.pages.flatMap((p) => p.els.filter((e) => e.t === 'text' && !e.hide).map((e) => e.text ?? '')) : (b?.pages ?? []).flatMap((p) => [p.headline, p.sub, p.button, p.note, p.receipt_note])).join('\n');
