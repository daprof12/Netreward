import { useEffect, useMemo, useState } from 'react';
import { Globe } from 'lucide-react';
import Flag from '@/components/ui/Flag';
import Picker from '@/components/ui/Picker';
import { countryName } from '@/lib/countryName';
import { supabase } from '@/lib/supabase';
import { useAdminCountry } from '@/stores/useAdminCountry';

/** One country for all admin pages. */
export default function CountryFilter() {
  const { country, choose } = useAdminCountry(), [all, setAll] = useState<{ code: string; users: number }[]>([]), [old, setOld] = useState(false);
  useEffect(() => { void supabase.rpc('admin_countries').then(({ data, error }) => { setOld(error?.code === 'PGRST202'); if (data) setAll(data); }); }, []);
  const options = useMemo(() => {
    const list = country && !all.some((c) => c.code === country) ? [...all, { code: country, users: 0 }] : all;
    const named = list.map((c) => ({ value: c.code, name: c.code === 'XX' ? 'Country not known' : countryName(c.code), note: c.users.toLocaleString('en'), icon: <Flag code={c.code} /> })).sort((a, b) => (a.value === 'XX' ? 1 : b.value === 'XX' ? -1 : a.name.localeCompare(b.name)));
    return [{ value: '', name: 'All countries', note: all.reduce((n, c) => n + c.users, 0).toLocaleString('en'), icon: <Globe size={18} className="shrink-0 w-5 text-accent-primary" aria-hidden /> }, ...named];
  }, [all, country]);
  if (old) return null; // the database does not know the filter yet
  return <Picker label="Country for all admin pages" value={country ?? ''} options={options} onPick={(v) => choose(v || null)} className={`w-40 sm:w-56 ${country ? '!border-accent-primary bg-accent-primary/10' : 'bg-bg-secondary'}`} />;
}
