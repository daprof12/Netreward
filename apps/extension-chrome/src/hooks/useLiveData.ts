import { useEffect } from 'react';
import { catchUp, has, onLive, startLive, syncPreferences } from '../lib/liveSync';
import { useAuthStore } from '../stores/useAuthStore';
import { useSettingsStore, type Currency, type Theme } from '../stores/useSettingsStore';
import { useTrackingStore } from '../stores/useTrackingStore';

/** Keeps the popup up to date while it is open. Used once, in App. */
export function useLiveData() {
  const id = useAuthStore((s) => s.profile?.id);
  useEffect(() => {
    if (!id) return;
    const stop = startLive(id);
    const off = onLive(null, (now) => {
      if (has(now, 'wallets', 'transactions', 'user_campaigns')) void useTrackingStore.getState().fetchDashboardData(id);
      if (has(now, 'campaigns', 'user_campaigns')) void useTrackingStore.getState().fetchCampaigns(id);
      if (has(now, 'users')) void useAuthStore.getState().refreshProfile();
      if (has(now, 'kv_settings')) void useSettingsStore.getState().fetchNrtPrice();
    });
    const back = () => catchUp();
    window.addEventListener('online', back);
    return () => { stop(); off(); window.removeEventListener('online', back); };
  }, [id]);

  useEffect(() => {
    if (!id) return;
    const saved = () => (useAuthStore.getState().profile as { app_preferences?: { theme?: 'System' | 'Light' | 'Dark'; currency?: string } } | null)?.app_preferences;
    return syncPreferences({
      userId: id, saved,
      local: () => { const { theme, currency } = useSettingsStore.getState(); const has = saved()?.currency; // a currency that only the big apps know stays
        return { theme, currency: has ? (['USD', 'EUR', 'GBP', 'NGN'].includes(has) ? currency : undefined) : currency === 'USD' ? undefined : currency }; },
      use: (p) => {
        const s = useSettingsStore.getState();
        if (p.theme && ['System', 'Light', 'Dark'].includes(p.theme) && p.theme !== s.theme) void s.setTheme(p.theme as Theme);
        if (p.currency && ['USD', 'EUR', 'GBP', 'NGN'].includes(p.currency) && p.currency !== s.currency) void s.setCurrency(p.currency as Currency);
      },
      onLocal: (f) => useSettingsStore.subscribe((s, o) => { if (s.theme !== o.theme || s.currency !== o.currency) f(); }),
      onSaved: (f) => useAuthStore.subscribe((s, o) => { if (s.profile !== o.profile) f(); }),
    });
  }, [id]);
}
