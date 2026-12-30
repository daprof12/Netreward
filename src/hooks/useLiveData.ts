import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { catchUp, has, onLive, refreshLists, startLive, syncPreferences } from '@/lib/liveSync';
import { onReturn } from '@/lib/platform';
import { useAuthStore } from '@/stores/useAuthStore';
import { isLang } from '@/lib/i18n';
import { useRegionStore } from '@/stores/useRegionStore';
import { refreshPrice, useCurrencyStore } from '@/stores/useCurrencyStore';
import { ALL_CURRENCIES } from '@/lib/region';
import { useIspStore } from '@/stores/useIspStore';
import { useNotificationStore } from '@/stores/useNotificationStore';
import { useP2PStore } from '@/stores/useP2PStore';
import { useSpStore } from '@/stores/useSpStore';
import { useStoreStore } from '@/stores/useStoreStore';
import { useThemeStore } from '@/stores/useThemeStore';
import { useWalletStore } from '@/stores/useWalletStore';

/** Keeps everything on screen up to date while someone is signed in. Used once, at the top of the app. */
export function useLiveData() {
  const lists = useQueryClient(), id = useAuthStore((s) => s.user?.id), isAdmin = useAuthStore((s) => s.role === 'admin');
  useEffect(() => {
    if (!id) return;
    const stop = startLive(id, isAdmin);
    const off = onLive(null, (now) => {
      refreshLists(lists, now);
      if (has(now, 'wallets', 'transactions')) void useWalletStore.getState().fetchBalance(id);
      if (has(now, 'notifications')) void useNotificationStore.getState().fetchNotifications(id);
      if (has(now, 'p2p_orders')) void useP2PStore.getState().fetchOrders(id);
      if (has(now, 'p2p_offers')) void useP2PStore.getState().fetchOffers();
      if (has(now, 'payment_accounts')) void useP2PStore.getState().fetchPaymentAccounts(id);
      if (has(now, 'kv_settings')) void refreshPrice();
      if (has(now, 'users')) void useAuthStore.getState().refreshProfile();
      if (has(now, 'campaigns', 'services', 'networks', 'user_campaigns')) {
        const role = useAuthStore.getState().active_role;
        if (role === 'sp') void useSpStore.getState().initialize(id); else if (role === 'isp') void useIspStore.getState().initialize(id); else if (role === 'store') void useStoreStore.getState().initialize(id);
      }
    });
    const back = onReturn(catchUp);
    return () => { stop(); off(); back(); };
  }, [id, isAdmin, lists]);

  useEffect(() => {
    if (!id) return;
    return syncPreferences({
      userId: id,
      saved: () => (useAuthStore.getState().profile as { app_preferences?: object } | null)?.app_preferences,
      local: () => ({ theme: useThemeStore.getState().theme, currency: useCurrencyStore.getState().chosen ? useCurrencyStore.getState().selectedCurrency.split(' ')[0] : undefined, language: useRegionStore.getState().chosen ? useRegionStore.getState().lang : undefined }),
      use: (p) => { if (p.theme) useThemeStore.getState().setTheme(p.theme); if (ALL_CURRENCIES.includes(p.currency ?? '')) useCurrencyStore.getState().setCurrency(p.currency!); else if (p.currency === 'auto') useCurrencyStore.getState().automatic(useRegionStore.getState().country); if (isLang(p.language)) useRegionStore.getState().setLang(p.language); else if (p.language === 'auto') useRegionStore.getState().automatic(); },
      onLocal: (f) => { const a = useThemeStore.subscribe(f), b = useCurrencyStore.subscribe(f), c = useRegionStore.subscribe(f); return () => { a(); b(); c(); }; },
      onSaved: (f) => useAuthStore.subscribe((s, o) => { if (s.profile !== o.profile) f(); }),
    });
  }, [id]);
}
