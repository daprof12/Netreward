// The same file is used by the web and desktop app, the phone app and the extension (`node check-shared.mjs` compares them).
import { useEffect, useRef } from 'react';
import { supabase } from './supabase';

/**
 * Live updates. The database says which part of an account changed ("wallets"), and the app loads that part again
 * through the normal access rules. See security-fixes/36_live_sync.sql.
 */
type Listener = { parts: string[] | null; run: (changed: Set<string>) => void };
const ALL = '*'; // something may have been missed: load everything again
const listeners = new Set<Listener>();
let changed = new Set<string>(), soon: ReturnType<typeof setTimeout> | undefined;
let open = 0, person = '', lastAll = Date.now(), closing: Promise<unknown> = Promise.resolve();

function tell(part: string) {
  changed.add(part);
  soon ??= setTimeout(() => {
    const now = changed; changed = new Set(); soon = undefined;
    if (now.has(ALL)) lastAll = Date.now();
    for (const l of [...listeners]) if (!l.parts || now.has(ALL) || l.parts.some((p) => now.has(p))) try { l.run(now); } catch (e) { console.error('Live update', e); }
  }, 200);
}

/** Runs when one of these parts changed. Without parts: on every change. */
export function onLive(parts: string[] | null, run: (changed: Set<string>) => void) {
  const l = { parts, run }; listeners.add(l);
  return () => { listeners.delete(l); };
}
/** `onLive` for components. */
export function useLive(parts: string[], run: () => void) {
  const latest = useRef(run); useEffect(() => { latest.current = run; });
  const key = parts.join();
  useEffect(() => onLive(key.split(','), () => latest.current()), [key]);
}
export const has = (now: Set<string>, ...parts: string[]) => now.has(ALL) || parts.some((p) => now.has(p));

/** Loads everything again after sleep or lost internet. Not when that happened in the last few seconds. */
export function catchUp(seconds = 15) { if (person && Date.now() - lastAll > seconds * 1000) tell(ALL); }

/** Listens for this person until the returned function is called. */
export function startLive(userId: string, isAdmin = false) {
  let stopped = false; person = userId; lastAll = Date.now();
  const mine: ReturnType<typeof supabase.channel>[] = [];
  const topics = [`user:${userId}`, 'app', ...(isAdmin ? ['admin'] : [])];
  // A channel that is still closing cannot be opened again, so wait for that first.
  void closing.then(() => supabase.realtime.setAuth()).catch(() => {}).then(() => {
    if (stopped) return;
    for (const topic of topics) {
      let before = false, up = false;
      const ch = supabase.channel(topic, { config: { private: true } })
        .on('broadcast', { event: 'change' }, (m) => tell(String(m.payload?.t)))
        .subscribe((status) => {
          if (stopped) return;
          const now = status === 'SUBSCRIBED'; if (now !== up) open += now ? 1 : -1; up = now;
          if (now && before) tell(ALL); // the connection was gone for a while
          if (now) before = true;
        });
      mine.push(ch);
    }
  });
  // Without a connection the app asks once a minute instead.
  const timer = setInterval(() => { if (open < topics.length && !(typeof document !== 'undefined' && document.hidden)) catchUp(55); }, 60_000);
  return () => { stopped = true; clearInterval(timer); person = ''; open = 0; closing = Promise.allSettled(mine.map((ch) => supabase.removeChannel(ch))); };
}

/** Saved data of the lists that belong to each part (names used with react-query). */
export const LISTS: Record<string, string[]> = {
  wallets: ['wallet'],
  transactions: ['transactions', 'wallet', 'user_dashboard_stats'],
  user_campaigns: ['user_campaigns', 'campaign-enrollments', 'campaign_analytics', 'campaign_durations', 'recent_activity_campaigns', 'recent_sessions_raw', 'user_dashboard_stats', 'sp_dashboard_stats', 'isp_dashboard_stats',
    'user_device_stats', 'device_summaries', 'device_app_usage', 'spTelemetry', 'ispTelemetry', 'storeTelemetry', 'spHeatmap', 'ispHeatmap', 'storeHeatmap', 'userHeatmap', 'sp_device_sessions', 'isp_devices', 'store_device_sessions', 'getting_started'],
  campaigns: ['campaigns', 'user_campaigns', 'linkable_campaigns', 'getting_started'],
  services: ['getting_started', 'onboarded_platforms'], networks: ['getting_started'],
  devices: ['devices', 'device', 'device_summaries', 'user_device_stats', 'getting_started'],
  member_links: ['linkable_campaigns', 'devices', 'getting_started'],
  gaming_accounts: ['gaming_accounts', 'linked_accounts'], platform_user_links: ['gaming_accounts', 'linked_accounts'],
  withdrawal_requests: ['transactions', 'wallet', 'withdrawals'], user_payment_methods: ['payment_methods'],
  p2p_disputes: ['disputes'], support_tickets: ['support_tickets'], referrals: ['referrals'], users: ['profile'], kv_settings: ['referral_config'],
};
type Lists = { invalidateQueries: (f?: { queryKey: string[] }) => Promise<unknown> };
/** Marks the saved lists of the changed parts as old. Only the ones on screen are loaded again now. */
export function refreshLists(lists: Lists, now: Set<string>) {
  if (now.has(ALL)) { void lists.invalidateQueries(); return; }
  for (const key of new Set([...now].flatMap((p) => LISTS[p] ?? []))) void lists.invalidateQueries({ queryKey: [key] });
}

/** Theme and currency belong to the account, so a choice in one app shows up in the others. */
export interface Preferences { theme?: 'System' | 'Light' | 'Dark'; currency?: string; language?: string }
export function syncPreferences(o: { userId: string; saved: () => Preferences | null | undefined; local: () => Preferences; use: (p: Preferences) => void; onLocal: (f: () => void) => () => void; onSaved: (f: () => void) => () => void }) {
  let quiet = false, busyUntil = 0; const KEYS = ['currency', 'language'] as const;
  // 'auto' in the account: the person went back to automatic, so every device follows its country again.
  const same = (a: Preferences, b: Preferences) => (!a.theme || a.theme === b.theme) && KEYS.every((k) => !a[k] || a[k] === (b[k] ?? 'auto'));
  let last = o.local();
  const fromAccount = () => { const p = o.saved(); if (!p || Date.now() < busyUntil || same(p, o.local())) return; quiet = true; try { o.use(p); } finally { quiet = false; last = o.local(); } };
  const fromHere = () => {
    if (quiet) return; const p = JSON.parse(JSON.stringify(o.local())) as Preferences, before = o.saved(); for (const k of KEYS) if (last[k] && !p[k]) p[k] = 'auto'; last = o.local(); if (!before || same(p, before)) return;
    busyUntil = Date.now() + 4000; // the account may still answer with the old choice
    void supabase.from('users').update({ app_preferences: { ...before, ...p } }).eq('id', o.userId).then(({ error }) => { if (error) console.warn('Theme, currency and language were not saved to the account', error.message); });
  };
  fromAccount(); const a = o.onLocal(fromHere), b = o.onSaved(fromAccount); return () => { a(); b(); };
}
