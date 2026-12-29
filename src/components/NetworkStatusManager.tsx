import { useEffect } from 'react';
import { isDesktopApp } from '@/lib/appAddress';
import { useToastStore } from '@/stores/useToastStore';

const OFFLINE_CHECK_MS = 4000;
const SLOW_CHECK_MS = 15000;

// Kept outside the component: App shows it on several screens, and a new screen must not repeat a message.
let toldOffline = false;
let toldSlow = false;

/** The browser's own "offline" flag is wrong with some VPNs and virtual network cards, so ask our own site. */
async function reallyOffline(): Promise<boolean> {
  if (navigator.onLine) return false;
  if (isDesktopApp) return true; // no site of its own to ask
  try {
    await fetch(`/favicon.svg?online=${Date.now()}`, { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(OFFLINE_CHECK_MS) });
    return false;
  } catch {
    return !navigator.onLine;
  }
}

/** Tells the user when the internet is gone, when it is back, and once per visit when it is very slow. */
export default function NetworkStatusManager() {
  const { showToast } = useToastStore();

  useEffect(() => {
    const connection = (navigator as any).connection;
    let offlineTimer: ReturnType<typeof setTimeout>;
    let slowTimer: ReturnType<typeof setTimeout>;
    let active = true;

    const isSlow = () => navigator.onLine && ['slow-2g', '2g'].includes(connection?.effectiveType);

    // Short interruptions, such as switching Wi-Fi, are not worth a message.
    const checkOffline = () => {
      clearTimeout(offlineTimer);
      if (navigator.onLine) return;
      offlineTimer = setTimeout(async () => {
        if (await reallyOffline() && active && !toldOffline) {
          toldOffline = true;
          showToast('No internet connection', 'danger');
        }
      }, OFFLINE_CHECK_MS);
    };
    const online = () => {
      clearTimeout(offlineTimer);
      if (toldOffline) showToast('Connection restored', 'success');
      toldOffline = false;
    };
    const checkSlow = () => {
      clearTimeout(slowTimer);
      if (toldSlow || !isSlow()) return;
      slowTimer = setTimeout(() => {
        if (toldSlow || !isSlow()) return;
        toldSlow = true;
        showToast('Your connection is very slow', 'warning');
      }, SLOW_CHECK_MS);
    };

    window.addEventListener('offline', checkOffline);
    window.addEventListener('online', online);
    connection?.addEventListener?.('change', checkSlow);
    checkOffline();
    checkSlow();

    return () => {
      active = false;
      clearTimeout(offlineTimer);
      clearTimeout(slowTimer);
      window.removeEventListener('offline', checkOffline);
      window.removeEventListener('online', online);
      connection?.removeEventListener?.('change', checkSlow);
    };
  }, [showToast]);

  return null;
}
