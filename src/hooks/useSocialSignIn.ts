import { useEffect, useState } from 'react';

/** Which sign-in methods the server has switched on. Unknown (null) until it answers. */
export function useSocialSignIn() {
  const [methods, setMethods] = useState<{ google: boolean; apple: boolean } | null>(null);
  useEffect(() => {
    let active = true;
    fetch(`${import.meta.env.VITE_SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY } })
      .then((r) => r.json())
      .then(({ external }) => { if (active) setMethods({ google: !!external?.google, apple: !!external?.apple }); })
      .catch(() => { /* email and password still work */ });
    return () => { active = false; };
  }, []);
  return methods;
}
