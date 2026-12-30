import { useEffect, useState } from 'react';
import { Globe } from 'lucide-react';
import { countryName } from '@/lib/countryName';
import { supabase } from '@/lib/supabase';
import { useAdminCountry } from '@/stores/useAdminCountry';

/** One country for all admin pages. */
export default function CountryFilter() {
  const { country, choose } = useAdminCountry(), [all, setAll] = useState<{ code: string; users: number }[]>([]), [old, setOld] = useState(false);
  useEffect(() => { void supabase.rpc('admin_countries').then(({ data, error }) => { setOld(error?.code === 'PGRST202'); if (data) setAll(data); }); }, []);
  if (old) return null; // the database does not know the filter yet
  const list = country && !all.some((c) => c.code === country) ? [...all, { code: country, users: 0 }] : all;
  const name = (c: string) => (c === 'XX' ? 'Country not known' : countryName(c));
  return <label className={`flex items-center gap-1.5 min-w-0 rounded-lg border px-2.5 ${country ? 'border-accent-primary bg-accent-primary/10' : 'border-glass-border bg-bg-secondary'}`}>
    <Globe size={16} className={`shrink-0 ${country ? 'text-accent-primary' : 'text-text-secondary'}`} aria-hidden />
    <select aria-label="Country for all admin pages" value={country ?? ''} onChange={(e) => choose(e.target.value || null)} className="min-h-11 min-w-0 w-32 sm:w-44 bg-transparent text-sm font-bold text-text-primary outline-none cursor-pointer text-ellipsis">
      <option value="">All countries</option>
      {list.map((c) => ({ ...c, name: name(c.code) })).sort((a, b) => (a.code === 'XX' ? 1 : b.code === 'XX' ? -1 : a.name.localeCompare(b.name))).map((c) => <option key={c.code} value={c.code}>{c.name} ({c.users.toLocaleString('en')})</option>)}
    </select></label>;
}
