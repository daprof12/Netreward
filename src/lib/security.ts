import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { askText, confirmAction } from '@/lib/confirm';
import { useToastStore } from '@/stores/useToastStore';
import { useLive } from '@/lib/liveSync';

export interface Threat {
  id: string; kind: string; level: 'high' | 'medium'; title: string; status: 'open' | 'resolved' | 'ignored'; n: number; ip: string | null;
  data: { accounts?: { id: string; email: string }[]; amount?: number; no_kyc?: boolean; new_account?: boolean; browser?: string; role?: string; ends?: string; what?: string[] };
  firstSeen: string; lastSeen: string; note: string | null; handledAt: string | null; handledBy: string | null;
  userId: string | null; email: string | null; userStatus: string | null; isAdmin: boolean | null; blocked: boolean;
}
export interface SecurityState {
  scannedAt: string | null; myIp: string | null; threats: Threat[];
  blocked: { net: string; reason: string | null; until: string; by: string | null }[];
  suspended: { id: string; email: string }[];
  adminSessions: { id: string; email: string; ip: string | null; browser: string | null; since: string; active: string; mine: boolean }[];
  controls: { maintenance_mode?: string; maintenance_end_time?: string; maintenance_message?: string; token_frozen?: string };
  checks: { openTables: string[]; openBuckets: string[]; owners: number; admins: number; adminsWithSecondStep: number; quietAdmins: string[]; blocking: boolean; timer: boolean; lastBackup: string | null };
}
type ActionId = 'block' | 'sign_out' | 'suspend' | 'open';
/** What a sign means, what to do first, and the buttons that fit. The first action is the main one. */
const KINDS: Record<string, { means: (t: Threat) => string; advice: string; actions: ActionId[]; open?: [label: string, to: string] }> = {
  signups: { means: (t) => `${t.n} accounts were made from this address within a day.`, advice: 'Often one person who wants several rewards. It can also be a school, a café or a phone network, so look at the accounts first.', actions: ['block'] },
  signup_wave: { means: (t) => `${t.n} new accounts within one hour.`, advice: 'Compare it with your posts and campaigns. If nothing explains it, turn on maintenance while you look.', actions: ['open'], open: ['See users', '/admin/users'] },
  accounts: { means: (t) => `${t.n} different accounts signed in from this address within a day.`, advice: 'Phone networks share addresses. Block it only if the accounts look alike.', actions: ['block'] },
  admin_place: { means: (t) => `${t.email ?? 'An admin'} signed in from a network that was never used before.`, advice: 'Ask this admin. If it was not them, end the sessions at once and change the password.', actions: ['sign_out', 'block'] },
  new_admin: { means: (t) => `${t.email ?? 'Somebody'} now has the role ${t.data.role ?? 'admin'}.`, advice: 'If no Owner did this, take the role away now.', actions: ['open', 'sign_out'], open: ['Check roles', '/admin/roles'] },
  resets: { means: (t) => `${t.n} people asked for a new password within one hour.`, advice: 'Somebody may be trying out email addresses. The accounts stay safe as long as the inboxes do.', actions: ['open'], open: ['See users', '/admin/users'] },
  withdrawal: { means: (t) => `${t.email ?? 'A member'} wants ${Number(t.data.amount ?? 0).toLocaleString('en')} NRT${t.data.no_kyc ? ', without an identity check' : ''}${t.data.new_account ? ', from an account that is less than a day old' : ''}.`, advice: 'Check where the NRT came from before you pay.', actions: ['open', 'suspend'], open: ['Check the withdrawal', '/admin/withdrawals'] },
  withdrawal_rush: { means: (t) => `${t.email ?? 'A member'} asked for ${t.n} withdrawals within one hour, ${Number(t.data.amount ?? 0).toLocaleString('en')} NRT in total.`, advice: 'Suspend the account if you do not know why. Nothing can be moved while it is suspended.', actions: ['suspend', 'open'], open: ['See withdrawals', '/admin/withdrawals'] },
  payout: { means: (t) => `${t.n} accounts are paid to the same place, ending in ${t.data.ends ?? '????'}.`, advice: 'It can be a family. It can also be one person with several accounts.', actions: ['open'], open: ['See withdrawals', '/admin/withdrawals'] },
  refused: { means: (t) => `The server refused ${t.n} usage reports from ${t.email ?? 'one member'} within one hour.`, advice: 'No NRT was paid for them. Suspend the account if it goes on.', actions: ['suspend', 'open'], open: ['See reports', '/admin/tracking'] },
  usage: { means: (t) => `${t.n} reports from ${t.email ?? 'one member'} look wrong${t.data.what?.length ? `: ${t.data.what.join(', ')}` : ''}.`, advice: 'Look at the reports and mark them there. This entry then closes by itself.', actions: ['open', 'suspend'], open: ['See reports', '/admin/tracking'] },
  device: { means: (t) => `${t.n} accounts use the same device.`, advice: 'It can be a family. It can also be one person with several accounts.', actions: ['open'], open: ['See devices', '/admin/devices'] },
};
export const kindOf = (t: Threat) => KINDS[t.kind] ?? { means: () => t.title, advice: '', actions: [] as ActionId[] };

export const ago = (d: string | null | undefined) => { if (!d) return 'never'; const m = Math.max(0, Math.round((Date.now() - +new Date(d)) / 6e4)); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`; };
export const when = (d: string) => new Date(d).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
/** "Chrome on Windows" in place of the long text a browser sends. */
export function browserName(s: string | null) {
  if (!s) return 'Unknown browser'; const b = /Edg\//.test(s) ? 'Edge' : /OPR\//.test(s) ? 'Opera' : /Firefox\//.test(s) ? 'Firefox' : /Chrome\//.test(s) ? 'Chrome' : /Safari\//.test(s) ? 'Safari' : s.split(/[ /]/)[0].slice(0, 20);
  const o = /Android/.test(s) ? 'Android' : /iPhone|iPad/.test(s) ? 'iPhone or iPad' : /Windows/.test(s) ? 'Windows' : /Mac OS/.test(s) ? 'Mac' : /Linux/.test(s) ? 'Linux' : ''; return o ? `${b} on ${o}` : b;
}
const toast = (m: string, t: 'success' | 'danger' | 'warning' = 'success') => useToastStore.getState().showToast(m, t);
const rpc = async <T,>(name: string, args: object = {}) => { const { data, error } = await (supabase as any).rpc(name, args); if (error) throw error; return data as T; };

/** Everything the security page and the dashboard card show, and the actions behind their buttons. Checked again every minute. */
export function useSecurity(on = true) {
  const [state, setState] = useState<SecurityState | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState('');
  const load = useCallback(async (scan = false) => {
    try { setState(await rpc<SecurityState>('security_overview', { p_scan: scan })); setError(''); }
    catch (e: any) { setError(e?.code === 'PGRST202' ? 'This needs database script 35, which has not been run yet.' : e?.message || 'The security check did not answer.'); }
  }, []);
  useEffect(() => { if (!on) return; void load(); const id = setInterval(() => { if (!document.hidden) void load(); }, 60000); return () => clearInterval(id); }, [on, load]);
  useLive(['security_threats'], () => { if (on) void load(); });
  const run = async (key: string, done: string | ((r: any) => string), f: () => Promise<any>) => { setBusy(key); try { const r = await f(); toast(typeof done === 'string' ? done : done(r)); await load(); return true; } catch (e: any) { toast(e?.message || 'That did not work', 'danger'); return false; } finally { setBusy(''); } };
  const act = (a: string, o: object = {}) => rpc<{ n: number }>('security_act', { p_action: a, ...o });
  const set = async (values: Record<string, string>, category: string) => { const { error } = await supabase.from('kv_settings').upsert(Object.entries(values).map(([key, value]) => ({ key, value, category, updated_at: new Date().toISOString() })), { onConflict: 'key' }); if (error) throw error; window.dispatchEvent(new Event('nr-controls')); };
  const sessions = (r: { n: number }) => `${r.n} ${r.n === 1 ? 'session' : 'sessions'} ended.`;

  return {
    state, error, busy, load,
    scan: () => run('scan', 'Checked.', () => load(true)),
    signOut: async (id: string, email: string) => (await confirmAction({ title: 'Sign this account out everywhere?', message: `${email} has to sign in again. Pages that are open can go on for up to one hour.`, confirmLabel: 'Sign out', danger: true })) && run(id, sessions, () => act('sign_out', { p_user: id })),
    suspend: async (id: string, email: string) => (await confirmAction({ title: 'Suspend this account?', message: `${email} is signed out, cannot sign in and cannot move NRT until you restore the account. You find it under Controls.`, confirmLabel: 'Suspend', danger: true })) && run(id, 'Account suspended.', () => act('suspend', { p_user: id })),
    restore: async (id: string, email: string) => (await confirmAction({ title: 'Restore this account?', message: `${email} can sign in and use NRT again.`, confirmLabel: 'Restore' })) && run(id, 'Account restored.', () => act('restore', { p_user: id })),
    endSession: async (id: string, email: string) => (await confirmAction({ title: 'End this session?', message: `${email} has to sign in again on that device.`, confirmLabel: 'End session', danger: true })) && run(id, 'Session ended.', () => act('end_session', { p_session: id })),
    block: async (ip: string, hours = 24, note = '') => (await confirmAction({ title: `Block ${ip}?`, message: `For ${hours < 48 ? `${hours} ${hours === 1 ? 'hour' : 'hours'}` : `${hours / 24} days`}, nobody can load data or do anything in the app from this address, and its sessions end. Other people on the same network are blocked too. Admins are never locked out.`, confirmLabel: 'Block', danger: true })) && run(ip, (r) => `Address blocked. ${sessions(r)}`, () => act('block_ip', { p_ip: ip, p_hours: hours, p_note: note })),
    unblock: (net: string) => run(net, 'Address is open again.', () => act('unblock_ip', { p_ip: net })),
    close: (t: Threat) => run(t.id, 'Closed. It comes back if something new happens.', () => act('resolve', { p_threat: t.id })),
    ignore: async (t: Threat) => { const why = await askText({ title: 'Always ignore this?', message: `"${t.title}" is not shown again for this case, even if it goes on.`, confirmLabel: 'Ignore', input: { label: 'Why is it harmless?', placeholder: 'The address of our office', required: true } }); return why !== null && run(t.id, 'It is ignored from now on.', () => act('ignore', { p_threat: t.id, p_note: why })); },
    reopen: (t: Threat) => run(t.id, 'Open again.', () => act('reopen', { p_threat: t.id })),
    recordBackup: (name: string) => run('backup', 'Backup written down.', () => act('backup', { p_note: name })),
    maintenance: async (turnOn: boolean, minutes = 60, message = '') => (!turnOn || await confirmAction({ title: 'Turn on maintenance?', message: 'Within 30 seconds everyone except admins sees the maintenance screen in the web app. The phone app does not show it.', confirmLabel: 'Turn on', danger: true }))
      && run('maintenance', turnOn ? 'Maintenance is on.' : 'Maintenance is off. Everyone can use the app.', () => set({ maintenance_mode: String(turnOn), maintenance_end_time: turnOn ? new Date(Date.now() + minutes * 6e4).toISOString() : '', ...(message ? { maintenance_message: message } : {}) }, 'system')),
    freeze: async (turnOn: boolean) => (await confirmAction(turnOn ? { title: 'Freeze NRT?', message: 'Nobody can withdraw, pay, trade, claim or fund campaigns until you unfreeze it.', confirmLabel: 'Freeze', typeToConfirm: 'FREEZE', danger: true } : { title: 'Unfreeze NRT?', message: 'Withdrawals, payments and trades work again.', confirmLabel: 'Unfreeze' }))
      && run('freeze', turnOn ? 'NRT is frozen.' : 'NRT works again.', () => set({ token_frozen: String(turnOn) }, 'emergency')),
    signOutAll: async () => (await confirmAction({ title: 'Sign everyone out?', message: 'All members, providers and stores have to sign in again. Admins stay signed in. Pages that are open can go on for up to one hour.', confirmLabel: 'Sign everyone out', danger: true })) && run('all', (n) => `${n} sessions ended.`, () => rpc<number>('admin_force_logout')),
  };
}
export type Security = ReturnType<typeof useSecurity>;
