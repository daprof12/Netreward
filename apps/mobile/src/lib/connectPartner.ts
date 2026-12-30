import * as WebBrowser from 'expo-web-browser';
import { finishConnection, startConnection, type FinishedConnection } from '@/lib/partnerReporting';
import { webLink } from '@/lib/links';

const RETURN = 'netreward://connect';
let last: { token: string; result: Promise<FinishedConnection> } | null = null;

/** Android can hand the return address to the browser window and to the app's /connect screen. Both get the same answer. */
export function finishOnce(token: string) {
  if (last?.token !== token) last = { token, result: finishConnection(token) };
  return last.result;
}

/** One tap: opens the partner, and finishes when it sends the person back. Null when they closed the window. */
export async function authenticateWith(kind: 'service' | 'network', id: string): Promise<FinishedConnection | null> {
  const url = webLink(await startConnection(kind, id));
  if (!url) throw new Error('This partner has no valid address.');
  const back = await WebBrowser.openAuthSessionAsync(url, RETURN);
  const token = back.type === 'success' && 'url' in back ? new URL(back.url).searchParams.get('done') : null;
  return token ? finishOnce(token) : null;
}
