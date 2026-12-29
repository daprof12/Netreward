import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { Camera, KeyRound, Loader2, LogOut, MonitorSmartphone, Moon, ShieldCheck, Sun, Trash2 } from 'lucide-react';
import Avatar from '@/components/ui/Avatar';
import CountrySelect from '@/components/CountrySelect';
import { useProfile } from '@/hooks/useProfile';
import { usePageTitle } from '@/hooks/usePageTitle';
import { AREA_LABEL, hasEveryArea } from '@/lib/adminAreas';
import { makeAvatar } from '@/lib/avatar';
import { confirmAction } from '@/lib/confirm';
import { supabase } from '@/lib/supabase';
import { useAdminAccess } from '@/stores/useAdminAccess';
import { useAuthStore } from '@/stores/useAuthStore';
import { useThemeStore } from '@/stores/useThemeStore';
import { useToastStore } from '@/stores/useToastStore';

const card = 'bg-bg-card border border-glass-border rounded-2xl';
const input = 'w-full min-h-11 bg-bg-secondary border border-glass-border rounded-xl px-3.5 text-sm outline-none focus:border-accent-primary';
const label = 'block text-xs font-bold text-text-secondary mb-1.5';
const soft = 'inline-flex items-center justify-center gap-2 min-h-11 px-4 rounded-xl border border-glass-border bg-bg-secondary text-sm font-bold hover:bg-glass-border disabled:opacity-50';
const strong = 'inline-flex items-center justify-center gap-2 min-h-11 px-5 rounded-xl bg-accent-primary text-white text-sm font-bold disabled:opacity-50';
const day = (d?: string) => (d ? new Date(d).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Unknown');
const words = (e: unknown, fallback: string) => (e as { message?: string })?.message || fallback;

/** The signed-in admin's own page: photo, details, password, sessions and signing out. */
export default function AdminProfile() {
  usePageTitle('Admin: My profile');
  const { user, refreshProfile } = useAuthStore();
  const { profile, isLoading, updateProfile } = useProfile();
  const { areas, names } = useAdminAccess();
  const { theme, setTheme } = useThemeStore();
  const { showToast } = useToastStore();
  const { askLogout } = useOutletContext<{ askLogout: () => void }>();
  const file = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({ display_name: '', phone: '', country: '' });
  const [nameError, setNameError] = useState('');
  const [busy, setBusy] = useState<'' | 'photo' | 'details' | 'password' | 'sessions'>('');
  const [pw, setPw] = useState({ now: '', next: '', again: '' });
  const [pwError, setPwError] = useState('');
  const saved = { display_name: profile?.display_name ?? '', phone: profile?.phone ?? '', country: profile?.country ?? '' };
  const savedKey = JSON.stringify(saved);
  useEffect(() => { setForm(JSON.parse(savedKey)); setNameError(''); }, [savedKey]);

  const changed = JSON.stringify(form) !== savedKey;
  const name = profile?.display_name || user?.email || 'Admin';
  const hasPassword = user?.identities ? user.identities.some(i => i.provider === 'email') : true;
  const all = hasEveryArea(areas ?? []);
  const save = async (values: Parameters<typeof updateProfile>[0]) => { await updateProfile(values); void refreshProfile(); };

  const pick = async (f?: File) => {
    if (!f) return;
    setBusy('photo');
    try { await save({ avatar_url: await makeAvatar(f) }); showToast('Your photo is updated.', 'success'); }
    catch (e) { showToast(words(e, 'The photo was not saved. Try again.'), 'danger'); }
    finally { setBusy(''); if (file.current) file.current.value = ''; }
  };
  const removePhoto = async () => {
    if (!(await confirmAction({ title: 'Remove your photo?', message: 'Your initials are shown instead.', confirmLabel: 'Remove photo', danger: true }))) return;
    setBusy('photo');
    try { await save({ avatar_url: null }); showToast('Your photo is removed.', 'success'); }
    catch (e) { showToast(words(e, 'The photo was not removed. Try again.'), 'danger'); }
    finally { setBusy(''); }
  };
  const saveDetails = async (e: FormEvent) => {
    e.preventDefault();
    const next = { display_name: form.display_name.trim(), phone: form.phone.trim() || null, country: form.country || null };
    if (next.display_name.length < 2) return setNameError('Write a name of at least 2 letters.');
    if (next.phone && !/^\+?[\d\s()-]{6,20}$/.test(next.phone)) return showToast('Check the phone number. Use digits, for example +234 801 234 5678.', 'danger');
    setBusy('details'); setNameError('');
    try {
      if (next.display_name.toLowerCase() !== saved.display_name.toLowerCase()) {
        const { data, error } = await supabase.rpc('check_display_name_availability', { p_display_name: next.display_name });
        if (error) throw error;
        if (data && !data.available) return setNameError('Someone else uses this name. Choose another one.');
      }
      await save(next);
      showToast('Your details are saved.', 'success');
    } catch (err) { showToast(words(err, 'Your details were not saved. Try again.'), 'danger'); }
    finally { setBusy(''); }
  };
  const savePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (pw.next.length < 10) return setPwError('Use at least 10 characters.');
    if (pw.next !== pw.again) return setPwError('The two new passwords are not the same.');
    if (hasPassword && pw.next === pw.now) return setPwError('Choose a password that differs from the one you have now.');
    setBusy('password'); setPwError('');
    try {
      if (hasPassword) {
        const { error } = await supabase.auth.signInWithPassword({ email: user!.email!, password: pw.now });
        if (error) return setPwError(/invalid/i.test(error.message) ? 'Your current password is not right.' : error.message);
      }
      const { error } = await supabase.auth.updateUser({ password: pw.next });
      if (error) return setPwError(error.message);
      setPw({ now: '', next: '', again: '' });
      showToast('Your password is changed.', 'success');
    } catch (err) { setPwError(words(err, 'The password was not changed. Try again.')); }
    finally { setBusy(''); }
  };
  const endOthers = async () => {
    if (!(await confirmAction({ title: 'Sign out your other devices?', message: 'You stay signed in here. A page that is open elsewhere can go on for up to one hour.', confirmLabel: 'Sign them out' }))) return;
    setBusy('sessions');
    const { error } = await supabase.auth.signOut({ scope: 'others' });
    setBusy('');
    showToast(error ? error.message : 'Your other devices are signed out.', error ? 'danger' : 'success');
  };

  if (isLoading) return <div className="max-w-5xl mx-auto space-y-5" aria-label="Loading">{[40, 64, 48].map(h => <div key={h} className={`${card} animate-pulse`} style={{ height: h * 4 }} />)}</div>;

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      <div>
        <h1 className="text-2xl font-black">My profile</h1>
        <p className="text-sm text-text-secondary mt-1">Your photo and details, as the other admins see them.</p>
      </div>

      <section className={`${card} p-5 md:p-6 flex flex-col sm:flex-row items-center sm:items-start gap-5 text-center sm:text-left`} aria-label="Photo and role">
        <div className="relative shrink-0">
          <Avatar src={profile?.avatar_url} name={name} size={104} />
          {busy === 'photo' && <span className="absolute inset-0 rounded-full bg-black/50 grid place-items-center text-white"><Loader2 size={26} className="animate-spin" /></span>}
        </div>
        <div className="flex-1 min-w-0 w-full">
          <h2 className="text-xl font-black break-words">{name}</h2>
          <p className="text-sm text-text-secondary break-all">{user?.email}</p>
          <p className="mt-2 inline-flex items-center gap-1.5 text-sm font-bold text-emerald-700 dark:text-emerald-400"><ShieldCheck size={16} />{names.join(', ') || 'No role'}</p>
          <div className="mt-4 flex flex-wrap justify-center sm:justify-start gap-2">
            <input ref={file} type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif" className="sr-only" tabIndex={-1} aria-label="Choose a photo" onChange={e => void pick(e.target.files?.[0])} />
            <button type="button" disabled={!!busy} className={soft} onClick={() => file.current?.click()}><Camera size={16} />{profile?.avatar_url ? 'Change photo' : 'Add a photo'}</button>
            {profile?.avatar_url && <button type="button" disabled={!!busy} className={soft} onClick={() => void removePhoto()}><Trash2 size={16} />Remove</button>}
          </div>
        </div>
      </section>

      <div className="grid lg:grid-cols-2 gap-5 items-start">
        <form className={`${card} p-5 md:p-6 space-y-4`} onSubmit={saveDetails}>
          <h2 className="font-bold">Your details</h2>
          <div>
            <label className={label} htmlFor="p-name">Name</label>
            <input id="p-name" className={input} maxLength={60} autoComplete="name" value={form.display_name} aria-invalid={!!nameError} aria-describedby={nameError ? 'p-name-e' : undefined} onChange={e => { setForm({ ...form, display_name: e.target.value }); setNameError(''); }} />
            {nameError && <p id="p-name-e" role="alert" className="text-xs mt-1.5 text-red-700 dark:text-red-400">{nameError}</p>}
          </div>
          <div>
            <label className={label} htmlFor="p-phone">Phone</label>
            <input id="p-phone" type="tel" className={input} maxLength={24} autoComplete="tel" placeholder="+234 801 234 5678" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} />
          </div>
          <div>
            <p className={label}>Country</p>
            <CountrySelect value={form.country} onChange={country => setForm({ ...form, country })} placeholder="Choose a country" />
          </div>
          <div>
            <p className={label}>Email</p>
            <p className="text-sm break-all">{user?.email}</p>
            <p className="text-xs text-text-secondary mt-0.5">You sign in with this address. It cannot be changed here.</p>
          </div>
          <div className="flex gap-2 pt-1">
            <button className={strong} disabled={!changed || !!busy}>{busy === 'details' && <Loader2 size={16} className="animate-spin" />}Save details</button>
            {changed && <button type="button" className={soft} disabled={!!busy} onClick={() => { setForm(saved); setNameError(''); }}>Undo</button>}
          </div>
        </form>

        <form className={`${card} p-5 md:p-6 space-y-4`} onSubmit={savePassword}>
          <div><h2 className="font-bold flex items-center gap-2"><KeyRound size={17} />Password</h2>{!hasPassword && <p className="text-sm text-text-secondary mt-1">You sign in with Google. You can add a password as a second way in.</p>}</div>
          <input type="text" name="username" autoComplete="username" value={user?.email ?? ''} readOnly hidden />
          {hasPassword && <div><label className={label} htmlFor="p-now">Current password</label><input id="p-now" type="password" required autoComplete="current-password" className={input} value={pw.now} onChange={e => { setPw({ ...pw, now: e.target.value }); setPwError(''); }} /></div>}
          <div><label className={label} htmlFor="p-next">New password</label><input id="p-next" type="password" required autoComplete="new-password" className={input} value={pw.next} onChange={e => { setPw({ ...pw, next: e.target.value }); setPwError(''); }} /><p className="text-xs text-text-secondary mt-1.5">At least 10 characters. Use it nowhere else.</p></div>
          <div><label className={label} htmlFor="p-again">New password again</label><input id="p-again" type="password" required autoComplete="new-password" className={input} value={pw.again} onChange={e => { setPw({ ...pw, again: e.target.value }); setPwError(''); }} /></div>
          {pwError && <p role="alert" className="text-sm text-red-700 dark:text-red-400">{pwError}</p>}
          <button className={strong} disabled={!!busy || !pw.next || !pw.again}>{busy === 'password' && <Loader2 size={16} className="animate-spin" />}Change password</button>
        </form>
      </div>

      <section className={`${card} p-5 md:p-6`}>
        <h2 className="font-bold">What you can do</h2>
        <p className="text-sm text-text-secondary mt-1">{all ? 'You are an Owner. Every page and action is open to you.' : 'Your role includes these areas. An Owner can change them.'}</p>
        {!all && <ul className="flex flex-wrap gap-2 mt-3">{(areas ?? []).map(a => <li key={a} className="px-3 py-1.5 rounded-lg bg-bg-secondary border border-glass-border text-sm">{AREA_LABEL[a] ?? a}</li>)}</ul>}
        {all && <Link to="/admin/roles" className="inline-block mt-3 text-sm font-bold underline">Manage admin roles</Link>}
        <dl className="grid sm:grid-cols-2 gap-4 mt-5 pt-5 border-t border-glass-border text-sm">
          <div><dt className="text-xs text-text-secondary">Last sign-in</dt><dd className="font-medium">{day(user?.last_sign_in_at)}</dd></div>
          <div><dt className="text-xs text-text-secondary">Account made</dt><dd className="font-medium">{day(user?.created_at)}</dd></div>
        </dl>
      </section>

      <section className={`${card} divide-y divide-glass-border`} aria-label="This device">
        <div className="p-5 flex flex-wrap items-center gap-3">
          {theme === 'Dark' ? <Moon size={20} /> : <Sun size={20} />}
          <div className="flex-1 min-w-44"><p className="text-sm font-bold">Appearance</p><p className="text-xs text-text-secondary">Only in this browser.</p></div>
          <div className="flex gap-1 p-1 rounded-xl bg-bg-secondary border border-glass-border">{(['Light', 'Dark', 'System'] as const).map(t => <button key={t} type="button" aria-pressed={theme === t} onClick={() => setTheme(t)} className={`min-h-9 px-3 rounded-lg text-sm font-bold ${theme === t ? 'bg-accent-primary text-white' : 'text-text-secondary hover:text-text-primary'}`}>{t}</button>)}</div>
        </div>
        <div className="p-5 flex flex-wrap items-center gap-3">
          <MonitorSmartphone size={20} />
          <div className="flex-1 min-w-44"><p className="text-sm font-bold">Your other devices</p><p className="text-xs text-text-secondary">Lost a phone, or used a shared computer? Sign out everywhere except here.</p></div>
          <button type="button" disabled={!!busy} className={soft} onClick={() => void endOthers()}>Sign them out</button>
        </div>
      </section>

      <button type="button" onClick={askLogout} className="w-full min-h-12 inline-flex items-center justify-center gap-2 rounded-2xl border border-red-600/40 bg-red-600/10 text-red-700 dark:text-red-400 font-bold hover:bg-red-600/20"><LogOut size={18} />Log out</button>
    </div>
  );
}
