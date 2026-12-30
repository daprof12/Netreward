import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useAuthStore } from '@/stores/useAuthStore';
import { useMeasureStore } from '@/stores/useMeasureStore';

/** This phone's own data use, for provider campaigns: when the app opens, comes back, and every few minutes while it is open. Used once, in the root layout. */
export function useMeasuring() {
  const id = useAuthStore((s) => s.user?.id);
  useEffect(() => {
    if (!id) return;
    const { load, send } = useMeasureStore.getState(), now = () => { if (useMeasureStore.getState().on && AppState.currentState === 'active') void send(id); };
    void load(id);
    const timer = setInterval(now, 5 * 60_000), front = AppState.addEventListener('change', now);
    return () => { clearInterval(timer); front.remove(); };
  }, [id]);
}
