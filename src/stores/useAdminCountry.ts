import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { customStorage } from '@/lib/storage';

/** The country chosen in the admin header: two letters, XX for "not known", or null for all countries. */
export const useAdminCountry = create<{ country: string | null; choose: (c: string | null) => void }>()(persist((set) => ({ country: null, choose: (country) => set({ country }) }), { name: 'admin-country', storage: createJSONStorage(() => customStorage) }));

/** These functions only read and know the header (security-fixes/56). Everything that changes something never gets it. */
const READS = /\/rpc\/(admin_devices|admin_gaming_accounts|admin_tracking_counts|admin_waitlist_purchases|crm_overview)(\?|$)/;
/** Adds the chosen country to a question of an admin page. The database then leaves out the rows of other countries. */
export function withCountry(url: string, init?: RequestInit): RequestInit | undefined {
  const { country } = useAdminCountry.getState();
  if (!country || !/^#?\/admin(\/|$)/.test(location.protocol === 'file:' ? location.hash : location.pathname) || !url.includes('/rest/v1/')) return init;
  // One known person or record always opens. Without this the admin's own account would be hidden too, and with it the admin pages.
  if (/[?&](id|user_id|auth_user_id|email)=eq\./.test(url)) return init;
  if (!(/^(GET|HEAD)$/i.test(init?.method ?? 'GET') || READS.test(url))) return init;
  const headers = new Headers(init?.headers); headers.set('x-admin-country', country);
  return { ...init, headers };
}
/** Pages about the whole platform, which are the same for every country. Banks, sellers and taxes do follow the country. */
export const isGlobalPage = (path: string, query = '') => (/^\/admin\/payments/.test(path) ? !/tab=(banks|sellers|tax)/.test(query) : /^\/admin\/(roles|blog|token|treasury|features|system|reward|leaderboard|api|profile|fees)/.test(path));
