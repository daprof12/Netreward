import { useState, useEffect } from 'react';

const STRENGTH: Record<string, number> = { 'slow-2g': 10, '2g': 25, '3g': 60, '4g': 100 };

/** The browser's rough estimate of the connection, as shown by the signal bars. */
export function useNetworkStatus() {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const connection = (navigator as any).connection;
  const [effectiveType, setEffectiveType] = useState<string | undefined>(connection?.effectiveType);

  useEffect(() => {
    const update = () => {
      setIsOnline(navigator.onLine);
      setEffectiveType(connection?.effectiveType);
    };
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    connection?.addEventListener?.('change', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
      connection?.removeEventListener?.('change', update);
    };
  }, [connection]);

  return { isOnline, effectiveType, signalPercentage: STRENGTH[effectiveType ?? '4g'] ?? 100 };
}
