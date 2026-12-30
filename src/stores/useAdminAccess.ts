import { create } from 'zustand';
import { supabase } from '@/lib/supabase';
import { canOpenPage, canUse } from '@/lib/adminAreas';

interface AdminAccess {
  /** Null until it is known. */
  areas: string[] | null;
  names: string[];
  failed: boolean;
  /** The code from the authenticator app: never set up, still to be entered, or done. */
  step: 'missing' | 'waiting' | 'done';
  /** Only when the server does not allow authenticator apps. */
  skip: () => void;
  load: () => Promise<void>;
  clear: () => void;
}

let skipped = false;
/** What the signed-in admin's role includes. It only decides what is shown: the database checks every request itself. */
export const useAdminAccess = create<AdminAccess>((set, get) => ({
  areas: null,
  names: [],
  failed: false,
  step: 'done',
  skip: () => { skipped = true; set({ step: 'done' }); },
  load: async () => {
    const { data, error } = await supabase.rpc('my_admin_role');
    // Before database script 31 has run, every admin can do everything.
    if (error?.code === 'PGRST202') return set({ areas: ['all'], names: ['Admin'], failed: false });
    if (error) return set({ failed: get().areas === null });
    const next = data as { areas: string[]; names: string[]; second_step?: AdminAccess['step'] };
    const same = JSON.stringify(next.areas) === JSON.stringify(get().areas);
    set({ areas: same ? get().areas : next.areas, names: next.names, failed: false, step: skipped && next.second_step === 'missing' ? 'done' : next.second_step ?? 'done' });
  },
  clear: () => set({ areas: null, names: [], failed: false, step: 'done' }),
}));

export function useCan(area: string | null) {
  return useAdminAccess(s => !!s.areas && canUse(s.areas, area));
}
export function useCanOpen() {
  const areas = useAdminAccess(s => s.areas);
  return (path: string) => !!areas && canOpenPage(areas, path);
}
