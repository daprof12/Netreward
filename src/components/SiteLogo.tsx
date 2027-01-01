import { useEffect, useState } from 'react';
import NrtLogo from '@/components/ui/NrtLogo';
import { SITE_ADDRESS } from '@/lib/appAddress';
import { supabase } from '@/lib/supabase';

/** Logo and name. They lead to the landing page, or to the waitlist while it is open (the same rule as the website's own). */
export default function SiteLogo() {
  const [page, setPage] = useState('/');
  useEffect(() => {
    void supabase.from('waitlist_settings').select('is_active, launch_date').eq('id', 1).maybeSingle().then(({ data }) => {
      if (data?.is_active && !(Date.parse(data.launch_date) <= Date.now())) setPage('/waitlist');
    });
  }, []);
  return (
    <a href={SITE_ADDRESS + page} className="inline-flex items-center justify-center gap-3 mb-2 rounded-xl outline-none transition-opacity hover:opacity-80 focus-visible:ring-2 focus-visible:ring-accent-primary">
      <NrtLogo size={44} animate="draw" />
      <h1 className="text-2xl font-bold tracking-tight text-gradient">NetReward</h1>
    </a>
  );
}
