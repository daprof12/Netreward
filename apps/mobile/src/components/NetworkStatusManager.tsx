import React, { useEffect, useRef, useCallback } from 'react';
import * as Network from 'expo-network';
import { useToastStore } from '@/stores/useToastStore';
import { AppState, AppStateStatus } from 'react-native';

/**
 * Polls network state every 10 seconds. Shows a toast after two offline checks in a row,
 * and another when the connection is back. Uses expo-network (no window.addEventListener).
 */
export default function NetworkStatusManager() {
  const { showToast } = useToastStore();
  const offlineChecks = useRef(0);
  const toldOffline = useRef(false);

  const checkNetwork = useCallback(async () => {
    try {
      const state = await Network.getNetworkStateAsync();
      const online = state.isConnected !== false && state.isInternetReachable !== false; // unknown is not offline;

      offlineChecks.current = online ? 0 : offlineChecks.current + 1;
      if (offlineChecks.current >= 2 && !toldOffline.current) {
        toldOffline.current = true;
        showToast('No internet connection', 'danger');
      } else if (online && toldOffline.current) {
        toldOffline.current = false;
        showToast('Connection restored', 'success');
      }
    } catch {
      // Silently ignore — network check isn't critical
    }
  }, [showToast]);

  useEffect(() => {
    // Initial check
    checkNetwork();

    // Poll every 10 seconds
    const interval = setInterval(checkNetwork, 10_000);

    // Also re-check when the app comes back to foreground
    const handleAppState = (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        checkNetwork();
      }
    };
    const subscription = AppState.addEventListener('change', handleAppState);

    return () => {
      clearInterval(interval);
      subscription.remove();
    };
  }, [checkNetwork]);

  return null;
}
