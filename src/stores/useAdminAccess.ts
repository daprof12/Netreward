import { create } from 'zustand';
import { supabase } from '@/lib/supabase';
import { canOpenPage, canUse } from '@/lib/adminAreas';

interface AdminAccess {
  /** Null until it is known. */
  areas: string[] | null;
  names: string[];
  failed: boolean;
  load: () => Promise<void>;
  clear: () => void;
}

/** What the signed-in admin's role includes. It only decides what is shown: the database checks every request itself. */
export const useAdminAccess = create<AdminAccess>((set, get) => ({
  areas: null,
  names: [],
  failed: false,
  load: async () => {
    const { data, error } = await supabase.rpc('my_admin_role');
    // Before database script 31 has run, every admin can do everything.
    if (error?.code === 'PGRST202') return set({ areas: ['all'], names: ['Admin'], failed: false });
    if (error) return set({ failed: get().areas === null });
    const next = data as { areas: string[]; names: string[] };
    const same = JSON.stringify(next.areas) === JSON.stringify(get().areas);
    set({ areas: same ? get().areas : next.areas, names: next.names, failed: false });
  },
  clear: () => set({ areas: null, names: [], failed: false }),
}));

export function useCan(area: string | null) {
  return useAdminAccess(s => !!s.areas && canUse(s.areas, area));
}
export function useCanOpen() {
  const areas = useAdminAccess(s => s.areas);
  return (path: string) => !!areas && canOpenPage(areas, path);
}
