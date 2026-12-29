import { useEffect } from 'react';
import { AppState } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { useQueryClient } from '@tanstack/react-query';
import { catchUp, has, onLive, refreshLists, startLive, syncPreferences } from '@/lib/liveSync';
import { useAuthStore } from '@/stores/useAuthStore';
import { CURRENCIES, refreshPrice, useCurrencyStore } from '@/stores/useCurrencyStore';
import { useIspStore } from '@/stores/useIspStore';
import { useNotificationStore } from '@/stores/useNotificationStore';
import { useMeasureStore } from '@/stores/useMeasureStore';
import { useP2PStore } from '@/stores/useP2PStore';
import { useSpStore } from '@/stores/useSpStore';
import { useStoreStore } from '@/stores/useStoreStore';
import { useThemeStore } from '@/stores/useThemeStore';
import { useWalletStore } from '@/stores/useWalletStore';

/** Keeps everything on screen up to date while someone is signed in. Used once, in the root layout. */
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
        const seller = role === 'sp' ? useSpStore : role === 'isp' ? useIspStore : role === 'store' ? useStoreStore : null;
        void seller?.getState().initialize(id);
      }
    });
    const front = AppState.addEventListener('change', (state) => { if (state === 'active') catchUp(); });
    let online = true; const net = NetInfo.addEventListener((n) => { const now = n.isConnected !== false; if (now && !online) catchUp(3); online = now; });
    return () => { stop(); off(); front.remove(); net(); };
  }, [id, isAdmin, lists]);

  // This phone's own data use, for provider campaigns: when the app opens, comes back, and every few minutes while it is open.
  useEffect(() => {
    if (!id) return;
    const { load, send } = useMeasureStore.getState(), now = () => { if (useMeasureStore.getState().on && AppState.currentState === 'active') void send(id); };
    void load(id);
    const timer = setInterval(now, 5 * 60_000), front = AppState.addEventListener('change', now);
    return () => { clearInterval(timer); front.remove(); };
  }, [id]);

  useEffect(() => {
    if (!id) return;
    return syncPreferences({
      userId: id,
      saved: () => (useAuthStore.getState().profile as { app_preferences?: object } | null)?.app_preferences,
      local: () => ({ theme: useThemeStore.getState().theme, currency: useCurrencyStore.getState().selectedCurrency.split(' ')[0] }),
      use: (p) => { if (p.theme) useThemeStore.getState().setTheme(p.theme); const c = CURRENCIES[p.currency ?? '']; if (c) useCurrencyStore.getState().setCurrency(`${c.code} (${c.symbol})`); },
      onLocal: (f) => { const a = useThemeStore.subscribe(f), b = useCurrencyStore.subscribe(f); return () => { a(); b(); }; },
      onSaved: (f) => useAuthStore.subscribe((s, o) => { if (s.profile !== o.profile) f(); }),
    });
  }, [id]);
}
