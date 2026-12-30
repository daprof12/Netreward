import { startConnection } from '@/lib/partnerReporting';
import { APP_ADDRESS, isDesktopApp } from '@/lib/appAddress';
import { webLink } from '@/lib/links';

/** One tap: the person signs in at the partner, who sends them back to /connect/done. True when it goes on in their own browser instead of here. */
export async function authenticateWith(kind: 'service' | 'network', id: string): Promise<boolean> {
  if (isDesktopApp) { // other websites open in the person's own browser, so the whole connection happens there
    window.open(`${APP_ADDRESS}/connect/${kind}/${id}`, '_blank', 'noopener');
    return true;
  }
  const url = webLink(await startConnection(kind, id));
  if (!url) throw new Error('This partner has no valid address.');
  window.location.assign(url);
  return false;
}
