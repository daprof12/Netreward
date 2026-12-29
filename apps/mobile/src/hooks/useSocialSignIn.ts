import { useEffect, useState } from 'react';
import { supabaseKey, supabaseUrl } from '@/lib/supabase';

/** Which sign-in buttons live supports. A button for a method that is switched off only gives an error, so it is not shown. */
export function useSocialSignIn() {
  const [methods, setMethods] = useState({ google: false, apple: false });
  useEffect(() => {
    let active = true;
    fetch(`${supabaseUrl}/auth/v1/settings`, { headers: { apikey: supabaseKey } })
      .then((r) => r.json())
      .then(({ external }) => { if (active) setMethods({ google: !!external?.google, apple: !!external?.apple }); })
      .catch(() => { /* email and password still work */ });
    return () => { active = false; };
  }, []);
  return methods;
}
