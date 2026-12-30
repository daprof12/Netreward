import { useEffect } from 'react';
import { t } from '@/lib/i18n';

const APP_NAME = 'NetReward';

/**
 * Sets the browser tab title.
 * Usage: usePageTitle('Dashboard') → "Dashboard | NetReward"
 *        usePageTitle()             → "NetReward"
 */
export function usePageTitle(pageTitle?: string) {
  useEffect(() => {
    const title = pageTitle ? `${t(pageTitle)} | ${APP_NAME}` : APP_NAME;
    document.title = title;
    return () => {
      document.title = APP_NAME; // reset on unmount
    };
  }, [pageTitle]);
}
