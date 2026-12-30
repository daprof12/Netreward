import { useEffect, useState } from 'react';
import { supabaseKey, supabaseUrl } from '@/lib/supabase';

/** Which sign-in methods the server has switched on. Unknown (null) until it answers. A button for a method that is off only gives an error. */
export function useSocialSignIn() {
  const [methods, setMethods] = useState<{ google: boolean; apple: boolean } | null>(null);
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
