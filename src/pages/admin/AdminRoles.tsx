import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { Check, Edit2, Key, Loader2, Plus, Power, Search, Shield, ShieldCheck, Trash2, Users, X } from 'lucide-react';
import { confirmAction } from '@/lib/confirm';
import { supabase } from '@/lib/supabase';
import { useToastStore } from '@/stores/useToastStore';
import { useAuthStore } from '@/stores/useAuthStore';
import { usePageTitle } from '@/hooks/usePageTitle';
import { ModalFrame } from '@/components/ui/Modal';
import { Skeleton } from '@/components/ui/skeleton';
import EmptyState from '@/components/ui/EmptyState';
import { ADMIN_AREAS, AREA_LABEL, AREA_LIST, hasEveryArea } from '@/lib/adminAreas';
import { useAdminAccess } from '@/stores/useAdminAccess';
import { Button } from '@/components/ui/Button';

const KEYS = AREA_LIST.map(([k]) => k);

/** Starting points for common jobs. */
const PRESETS: [name: string, areas: string[]][] = [
  ['Support', ['support', 'users', 'p2p']],
  ['Identity checks', ['kyc']],
  ['Finance', ['overview', 'transactions', 'earnings', 'withdrawals', 'payments', 'waitlist']],
  ['Campaigns', ['campaigns', 'services', 'networks', 'devices', 'leaderboard', 'creators', 'referrals']],
  ['Content', ['blog', 'crm']],
];

interface Role { id: string; name: string; email: string; permissions: string[]; status: string; created_at: string }
interface Admin { id: string; display_name: string | null; email: string; avatar_url: string | null; created_at: string }
type Draft = Pick<Role, 'name' | 'email' | 'permissions'> & { id?: string };

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const field = 'field';

function RoleForm({ start, admins, taken, onSave, onClose }: { start: Draft; admins: Admin[]; taken: string[]; onSave: (d: Draft) => Promise<void>; onClose: () => void }) {
  const [draft, setDraft] = useState(start);
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const email = draft.email.trim().toLowerCase();
  const errors = {
    name: !draft.name.trim() ? 'Give the role a name.' : '',
    email: !/^\S+@\S+\.\S+$/.test(email) ? 'Enter a full email address.' : taken.includes(email) ? 'This person already has a role. Edit that one.' : '',
    permissions: !draft.permissions.length ? 'Choose at least one area.' : '',
  };
  const owner = hasEveryArea(draft.permissions);
  const everything = KEYS.every(k => draft.permissions.includes(k));
  const on = (key: string) => draft.permissions.includes(key);
  const setAreas = (keys: string[], add: boolean) => {
    setDraft({ ...draft, permissions: add ? [...new Set([...draft.permissions, ...keys])] : draft.permissions.filter(p => !keys.includes(p)) });
  };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (errors.name || errors.email || errors.permissions) return;
    setSaving(true);
    await onSave({ ...draft, name: draft.name.trim(), email });
    setSaving(false);
  };
  const error = (text: string) => tried && text && <p role="alert" className="mt-1.5 text-xs font-medium text-red-500">{text}</p>;

  return (
    <ModalFrame onClose={onClose} position="center" className="flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-glass-border bg-bg-card">
      <form onSubmit={save} noValidate className="flex min-h-0 flex-col">
        <div className="flex items-center justify-between border-b border-glass-border p-4">
          <h2 className="text-lg font-black text-text-primary">{draft.id ? 'Edit role' : 'Add a role'}</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="grid h-11 w-11 place-items-center rounded-full bg-bg-secondary text-text-primary"><X size={18} /></button>
        </div>
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="role-name" className="field-label">Role name</label>
              <input id="role-name" className={field} value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} placeholder="Support team" />
              {error(errors.name)}
            </div>
            <div>
              <label htmlFor="role-email" className="field-label">Email of the person</label>
              <input id="role-email" type="email" list="role-admins" className={field} value={draft.email} onChange={e => setDraft({ ...draft, email: e.target.value })} placeholder="name@company.com" />
              <datalist id="role-admins">{admins.map(a => <option key={a.id} value={a.email}>{a.display_name}</option>)}</datalist>
              {error(errors.email)}
              {!errors.email && !admins.some(a => a.email.toLowerCase() === email) && <p className="mt-1.5 text-xs text-text-secondary">This account is not an admin yet. Set its Base Role to ADMIN in All Users, and the role starts to work.</p>}
            </div>
          </div>
          <fieldset className="relative">
            <legend className="mb-2 text-sm font-bold text-text-primary">What may this person do?</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {([[true, 'Owner', 'Everything. Can also make admins and change roles.'], [false, 'Chosen areas', 'Only sees and changes the areas you pick.']] as const).map(([value, title, what]) => (
                <label key={title} className={`relative flex cursor-pointer gap-3 rounded-xl border p-3 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent-primary ${owner === value ? 'border-accent-primary bg-accent-primary/10' : 'border-glass-border hover:bg-bg-secondary'}`}>
                  <input type="radio" name="role-kind" className="mt-1 h-4 w-4 shrink-0 accent-accent-primary" checked={owner === value} onChange={() => setDraft({ ...draft, permissions: value ? ['all'] : [] })} />
                  <span><span className="block text-sm font-bold text-text-primary">{title}</span><span className="block text-xs text-text-secondary">{what}</span></span>
                </label>
              ))}
            </div>
          </fieldset>
          {!owner && <fieldset className="relative">
            <legend className="sr-only">Areas</legend>
            <p className="mb-2 text-xs font-medium text-text-secondary">Start from a common job</p>
            <div className="mb-4 flex flex-wrap gap-2">
              {PRESETS.map(([name, areas]) => (
                <button key={name} type="button" onClick={() => setDraft({ ...draft, name: draft.name || name, permissions: areas })} className="min-h-10 rounded-full border border-glass-border bg-bg-card px-4 text-xs font-bold text-text-primary hover:border-accent-primary">{name}</button>
              ))}
            </div>
            <div className="mb-3 flex items-center justify-between gap-3">
              <p className="text-sm font-bold text-text-primary">Areas <span className="font-medium text-text-secondary">{draft.permissions.length} of {KEYS.length}</span></p>
              <button type="button" onClick={() => setAreas(KEYS, !everything)} className="min-h-10 px-2 text-sm font-bold text-accent-primary">{everything ? 'Clear all' : 'Choose all'}</button>
            </div>
            <div className="space-y-4">
              {ADMIN_AREAS.map(g => (
                <div key={g.title}>
                  <p className="mb-2 text-xs font-medium text-text-secondary">{g.title}</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {g.items.map(([key, label, what]) => (
                      <label key={key} className={`relative flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent-primary ${on(key) ? 'border-accent-primary bg-accent-primary/10' : 'border-glass-border hover:bg-bg-secondary'}`}>
                        <input type="checkbox" className="sr-only" checked={on(key)} onChange={e => setAreas([key], e.target.checked)} />
                        <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border ${on(key) ? 'border-accent-primary bg-accent-primary text-white' : 'border-text-secondary/50'}`}>{on(key) && <Check size={14} />}</span>
                        <span className="min-w-0"><span className="block text-sm font-bold text-text-primary">{label}</span><span className="block text-xs text-text-secondary">{what}</span></span>
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            {error(errors.permissions)}
          </fieldset>}
        </div>
        <div className="flex gap-3 border-t border-glass-border p-4">
          <Button type="button" onClick={onClose} variant="secondary" className="flex-1">Cancel</Button>
          <Button type="submit" disabled={saving} className="flex-1">{saving && <Loader2 size={16} className="animate-spin" />}{draft.id ? 'Save changes' : 'Add role'}</Button>
        </div>
      </form>
    </ModalFrame>
  );
}

export default function AdminRoles() {
  usePageTitle('Admin — Roles');
  const { showToast } = useToastStore();
  const { user } = useAuthStore();
  const [roles, setRoles] = useState<Role[] | null>(null);
  const [admins, setAdmins] = useState<Admin[]>([]);
  const [failed, setFailed] = useState(false);
  const [steps, setSteps] = useState<Record<string, boolean>>({});
  const [draft, setDraft] = useState<Draft | null>(null);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'all' | 'active' | 'disabled'>('all');

  const load = useCallback(async () => {
    setFailed(false);
    const [r, a] = await Promise.all([
      supabase.from('admin_roles').select('*').order('created_at', { ascending: false }),
      supabase.from('users').select('id, display_name, email, avatar_url, created_at').eq('role', 'admin').order('created_at'),
    ]);
    if (r.error || a.error) { console.error(r.error ?? a.error); setFailed(true); return; }
    setRoles((r.data ?? []).map((x: any) => ({ ...x, name: x.name || x.role_name || 'Role without a name', email: x.email ?? '', permissions: Array.isArray(x.permissions) ? x.permissions : [], status: x.status ?? 'active' })));
    setAdmins((a.data ?? []) as Admin[]);
    const second = await supabase.rpc('admin_second_steps');
    if (!second.error) setSteps(second.data ?? {});
  }, []);
  useEffect(() => { void load(); }, [load]);

  const list = roles ?? [];
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (roles ?? []).filter(r => (status === 'all' || (r.status === 'active') === (status === 'active')) && (!q || `${r.name} ${r.email}`.toLowerCase().includes(q)));
  }, [roles, search, status]);
  const roleOf = (email: string) => list.find(r => r.email.toLowerCase() === email.toLowerCase());

  const save = async (d: Draft) => {
    const values = { role_name: d.name, name: d.name, email: d.email, permissions: d.permissions };
    const { error } = d.id
      ? await supabase.from('admin_roles').update(values).eq('id', d.id)
      : await supabase.from('admin_roles').insert({ ...values, status: 'active' });
    if (error) { showToast(error.message || 'The role was not saved.', 'error'); return; }
    showToast(d.id ? 'Role saved.' : 'Role added.', 'success');
    setDraft(null);
    await Promise.all([load(), useAdminAccess.getState().load()]);
  };

  const toggle = async (role: Role) => {
    const next = role.status === 'active' ? 'disabled' : 'active';
    if (next === 'disabled' && !(await confirmAction({ title: `Turn off the role ${role.name}?`, message: `${role.email} can no longer open anything in the admin area until you turn it on again.`, confirmLabel: 'Turn off', danger: true }))) return;
    const { error } = await supabase.from('admin_roles').update({ status: next }).eq('id', role.id);
    if (error) { showToast(error.message || 'The role was not changed.', 'error'); return; }
    setRoles(prev => (prev ?? []).map(r => (r.id === role.id ? { ...r, status: next } : r)));
    showToast(next === 'active' ? 'Role turned on.' : 'Role turned off.', 'success');
  };

  const resetStep = async (a: Admin) => {
    const who = a.display_name || a.email;
    if (!(await confirmAction({ title: `Reset the second step of ${who}?`, message: 'Do this only when you have spoken to them and they lost their phone. They are signed out everywhere and set it up again with their password.', confirmLabel: 'Reset', danger: true }))) return;
    const { error } = await supabase.rpc('admin_reset_second_step', { p_user: a.id });
    if (error) { showToast(error.message || 'It was not reset.', 'error'); return; }
    showToast('The second step is reset.', 'success');
    void load();
  };

  const remove = async (role: Role) => {
    if (!(await confirmAction({ title: `Delete the role ${role.name}?`, message: `${role.email} can no longer open anything in the admin area. The account itself stays.`, confirmLabel: 'Delete', danger: true }))) return;
    const { error } = await supabase.from('admin_roles').delete().eq('id', role.id);
    if (error) { showToast(error.message || 'The role was not deleted.', 'error'); return; }
    setRoles(prev => (prev ?? []).filter(r => r.id !== role.id));
    showToast('Role deleted.', 'success');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-text-primary">Admin roles</h1>
          <p className="text-sm text-text-secondary">A person only sees and changes the areas of their role. The database checks it too.</p>
        </div>
        <Button onClick={() => setDraft({ name: '', email: '', permissions: [] })}><Plus size={16} /> Add role</Button>
      </div>

      <div className="stat-grid md:grid-cols-4">
        {[
          { label: 'Admin accounts', value: admins.length, icon: Users, color: '#10B981' },
          { label: 'Roles', value: list.length, icon: Shield, color: '#3B82F6' },
          { label: 'Owners', value: list.filter(r => r.status === 'active' && hasEveryArea(r.permissions) && admins.some(a => a.email.toLowerCase() === r.email.toLowerCase())).length, icon: ShieldCheck, color: '#8B5CF6' },
          { label: 'Admins without access', value: admins.filter(a => roleOf(a.email)?.status !== 'active').length, icon: Key, color: '#F59E0B' },
        ].map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="rounded-2xl border border-glass-border bg-bg-card p-4">
            <span className="mb-3 grid h-9 w-9 place-items-center rounded-full ink" style={{ backgroundColor: `${color}26`, '--c': color } as React.CSSProperties}><Icon size={18} /></span>
            {roles || failed ? <p className="text-2xl font-black tabular-nums text-text-primary">{failed ? '-' : value}</p> : <Skeleton className="h-8 w-12" />}
            <p className="mt-0.5 text-xs font-medium text-text-secondary">{label}</p>
          </div>
        ))}
      </div>

      {failed ? (
        <EmptyState icon={<Shield size={28} />} title="The roles did not load" message="Check your connection, then try again." action={{ label: 'Try again', onClick: load }} />
      ) : (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)]">
          <section className="rounded-2xl border border-glass-border bg-bg-card" aria-labelledby="admins-title">
            <div className="border-b border-glass-border p-4">
              <h2 id="admins-title" className="font-bold text-text-primary">People with admin access</h2>
              <p className="mt-0.5 text-xs text-text-secondary">Without a role that is on, an account opens nothing.</p>
            </div>
            <ul className="divide-y divide-glass-border">
              {!roles && [1, 2].map(i => <li key={i} className="p-4"><Skeleton className="h-10 w-full" /></li>)}
              {admins.map(a => {
                const role = roleOf(a.email);
                return (
                  <li key={a.id} className="flex items-center gap-3 p-4">
                    <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-full bg-accent-primary font-bold text-white">{a.avatar_url ? <img src={a.avatar_url} alt="" className="h-full w-full object-cover" /> : (a.display_name || a.email)[0].toUpperCase()}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-text-primary">{a.display_name || a.email}{a.id === user?.id && ' (you)'}</p>
                      <p className="truncate text-xs text-text-secondary">{a.email}</p>
                      <p className="text-xs text-text-secondary">Since {day(a.created_at)}</p>
                      {a.id in steps && <p className="flex flex-wrap items-center gap-x-2 text-xs text-text-secondary">{steps[a.id] ? 'Signs in with a code' : 'No sign-in code yet'}{steps[a.id] && a.id !== user?.id && <button onClick={() => resetStep(a)} className="min-h-8 font-bold text-accent-primary">Lost phone</button>}</p>}
                    </div>
                    {role
                      ? <span className={`max-w-28 shrink-0 truncate rounded-md px-2 py-1 text-xs font-bold ${role.status === 'active' ? 'bg-green-500/15 text-green-500' : 'bg-red-500/15 text-red-500'}`}>{role.status === 'active' ? role.name : 'Off'}</span>
                      : <button onClick={() => setDraft({ name: '', email: a.email, permissions: [] })} className="min-h-10 shrink-0 px-2 text-xs font-bold text-accent-primary">Give a role</button>}
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="space-y-4" aria-label="Roles">
            {list.length > 0 && (
              <div className="flex flex-col gap-3 sm:flex-row">
                <div className="relative flex-1">
                  <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-text-secondary" />
                  <input aria-label="Search roles" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by role or email" className={`${field} pl-10`} />
                </div>
                <div className="grid grid-cols-3 gap-1 rounded-xl bg-bg-secondary p-1" role="group" aria-label="Status">
                  {([['all', 'All'], ['active', 'On'], ['disabled', 'Off']] as const).map(([key, label]) => (
                    <button key={key} aria-pressed={status === key} onClick={() => setStatus(key)} className={`min-h-9 rounded-lg px-4 text-sm font-bold ${status === key ? 'bg-bg-card text-text-primary shadow-sm' : 'text-text-secondary'}`}>{label}</button>
                  ))}
                </div>
              </div>
            )}

            {!roles ? (
              [1, 2].map(i => <Skeleton key={i} className="h-40 w-full rounded-2xl" />)
            ) : !shown.length ? (
              list.length
                ? <EmptyState icon={<Search size={28} />} title="No role matches" message="Try another word or show all roles." action={{ label: 'Show all', onClick: () => { setSearch(''); setStatus('all'); } }} />
                : <EmptyState icon={<Shield size={28} />} title="No roles yet" message="Give each admin the areas they work with." action={{ label: 'Add the first role', onClick: () => setDraft({ name: '', email: '', permissions: [] }) }} />
            ) : (
              shown.map(role => {
                const on = role.status === 'active';
                return (
                  <article key={role.id} className="rounded-2xl border border-glass-border bg-bg-card p-4 sm:p-5">
                    <div className="flex items-start gap-3">
                      <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${on ? 'bg-accent-primary text-white' : 'bg-bg-secondary text-text-secondary'}`}><Shield size={20} /></span>
                      <div className="min-w-0 flex-1">
                        <h3 className="truncate font-bold text-text-primary">{role.name}</h3>
                        <p className="truncate text-sm text-text-secondary">{role.email}</p>
                      </div>
                      <span className={`shrink-0 rounded-md px-2 py-1 text-xs font-bold ${on ? 'bg-green-500/15 text-green-500' : 'bg-red-500/15 text-red-500'}`}>{on ? 'On' : 'Off'}</span>
                    </div>
                    <ul className="mt-4 flex flex-wrap gap-1.5">
                      {(hasEveryArea(role.permissions) ? ['Owner, everything'] : role.permissions.map(p => AREA_LABEL[p] ?? p)).map(p => <li key={p} className="rounded-md bg-bg-secondary px-2.5 py-1 text-xs font-medium text-text-primary">{p}</li>)}
                      {!role.permissions.length && <li className="text-xs text-text-secondary">No areas chosen</li>}
                    </ul>
                    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-glass-border pt-4">
                      <Button onClick={() => setDraft({ id: role.id, name: role.name, email: role.email, permissions: role.permissions })} variant="secondary" className="flex-1"><Edit2 size={15} /> Edit</Button>
                      <Button onClick={() => toggle(role)} variant="secondary" className="flex-1"><Power size={15} /> Turn {on ? 'off' : 'on'}</Button>
                      <button aria-label={`Delete ${role.name}`} onClick={() => remove(role)} className="grid h-11 w-11 place-items-center rounded-xl text-red-500 hover:bg-red-500/10"><Trash2 size={18} /></button>
                    </div>
                  </article>
                );
              })
            )}
          </section>
        </div>
      )}

      <AnimatePresence>
        {draft && <RoleForm key={draft.id ?? 'new'} start={draft} admins={admins} taken={list.filter(r => r.id !== draft.id).map(r => r.email.toLowerCase())} onSave={save} onClose={() => setDraft(null)} />}
      </AnimatePresence>
    </div>
  );
}
