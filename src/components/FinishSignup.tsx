import { useEffect, useState } from 'react';
import { ArrowRight, Loader2, User as UserIcon } from 'lucide-react';
import CountrySelect from '@/components/CountrySelect';
import NrtLoader from '@/components/ui/NrtLoader';
import NrtLogo from '@/components/ui/NrtLogo';
import { forgetSignupChoices, signupChoices } from '@/lib/socialSignIn';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/stores/useAuthStore';

const TYPES = [
  ['user', 'Personal', 'Earn NRT for the internet you use'],
  ['influencer', 'Influencer', 'Earn by completing tasks and sharing'],
  ['sp', 'Service provider', 'Reward people for using your app or website'],
  ['isp', 'Internet provider', 'Reward your customers for their data'],
  ['store', 'Store', 'Sell and accept NRT'],
] as const;

/** Google and Apple give us an e-mail address only. Someone new answers the sign-up questions here, once, before the app opens. */
export default function FinishSignup({ onDone }: { onDone: () => void }) {
  const { user, refreshProfile, signOut } = useAuthStore();
  const [asking, setAsking] = useState(false);
  const [name, setName] = useState('');
  const [country, setCountry] = useState('');
  const [type, setType] = useState('user');
  const [problem, setProblem] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    supabase.rpc('needs_signup_details').then(({ data }) => {
      if (!active) return;
      if (data !== true) { onDone(); return; }
      const chosen = signupChoices();
      setName(chosen.displayName || user?.user_metadata?.full_name || user?.user_metadata?.name || '');
      setCountry(chosen.country || '');
      if (TYPES.some(([id]) => id === chosen.role)) setType(chosen.role!);
      setAsking(true);
    });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  if (!asking) return <NrtLoader message="Authenticating…" />;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setProblem('');
    if (name.trim().length < 2) { setProblem('Choose a display name.'); return; }
    if (!country) { setProblem('Choose your country.'); return; }
    setSaving(true);
    const { error } = await supabase.rpc('finish_social_signup', { p_display_name: name.trim(), p_country: country, p_role: type });
    if (error) { setProblem(error.message); setSaving(false); return; }
    forgetSignupChoices();
    await refreshProfile();
    onDone();
  };

  return (
    <div className="min-h-screen bg-bg-primary flex items-center justify-center p-4">
      <form onSubmit={save} className="glass w-full max-w-sm rounded-[24px] p-6 space-y-4">
        <div className="text-center space-y-2">
          <div className="flex justify-center"><NrtLogo size={44} /></div>
          <h1 className="text-xl font-bold text-text-primary">Finish your account</h1>
          <p className="text-sm text-text-secondary">You are signed in as {user?.email}. Three answers and you are ready.</p>
        </div>
        <div className="relative">
          <UserIcon className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" size={20} />
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} aria-label="Display name" placeholder="Display name (others can see it)"
            className="w-full bg-bg-secondary border border-glass-border rounded-xl py-3 pl-10 pr-4 text-text-primary outline-none focus:border-accent-primary" />
        </div>
        <CountrySelect value={country} onChange={setCountry} placeholder="Select your country" />
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-text-primary mb-2">Account type</legend>
          {TYPES.map(([id, label, text]) => (
            <label key={id} className={`flex items-center gap-3 rounded-xl border px-3 py-2 cursor-pointer ${type === id ? 'border-accent-primary bg-accent-primary/10' : 'border-glass-border'}`}>
              <input type="radio" name="type" value={id} checked={type === id} onChange={() => setType(id)} className="accent-accent-primary" />
              <span><span className="block text-sm font-semibold text-text-primary">{label}</span><span className="block text-xs text-text-secondary">{text}</span></span>
            </label>
          ))}
        </fieldset>
        {problem && <p role="alert" className="text-sm text-red-500">{problem}</p>}
        <button type="submit" disabled={saving} className="btn btn-primary w-full justify-center">
          {saving ? <Loader2 size={18} className="animate-spin" /> : <>Continue <ArrowRight size={18} /></>}
        </button>
        <button type="button" onClick={() => void signOut()} className="w-full text-sm text-text-secondary hover:underline">Use another account</button>
      </form>
    </div>
  );
}
