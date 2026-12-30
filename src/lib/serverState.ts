import { create } from 'zustand';
import { errors } from './errors';
import { withCountry } from '@/stores/useAdminCountry';

interface ServerState {
  /** The server cannot be reached, checked twice. */
  down: boolean;
  /** The server answers, but part of this page could not be read. */
  part: boolean;
  /** Tables and functions whose last answer was an error. Their lists are empty because of that, not because there is nothing. */
  failed: Record<string, true>;
  /** Changes when a page has to start again. */
  round: number;
}
export const useServerState = create<ServerState>(() => ({ down: false, part: false, failed: {}, round: 0 }));

let ask: () => Promise<boolean> = async () => true, checking: Promise<boolean> | null = null;
/** Tells this file how to ask whether the server is there. */
export const setProbe = (f: () => Promise<boolean>) => { ask = f; };

/** Asks the server itself and remembers the answer. */
export function checkServer() {
  checking ??= ask().then((up) => { if (useServerState.getState().down === up) useServerState.setState({ down: !up }); checking = null; return up; });
  return checking;
}

const nameOf = (url: string) => /\/rest\/v1\/(?:rpc\/)?(\w+)/.exec(url)?.[1];
function mark(name: string | undefined, bad: boolean) {
  if (!name) return;
  const { failed } = useServerState.getState();
  if (bad === !!failed[name]) return;
  const next = { ...failed };
  if (bad) next[name] = true; else delete next[name];
  useServerState.setState({ failed: next });
}

/** Used by supabase-js for every request, so no page has to remember to look for errors. */
export const watchedFetch: typeof fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const reads = /^(GET|HEAD)$/i.test(init?.method ?? 'GET'), name = reads || url.includes('/rpc/') ? nameOf(url) : undefined;
  try {
    const r = await fetch(input, withCountry(url, init));
    void errors.answer(url, init?.method ?? 'GET', r);
    // 406: one row was asked for and there is none. That is an answer.
    mark(name, !r.ok && r.status !== 406);
    if (r.status >= 500) {
      if (name) useServerState.setState({ part: true });
      if (r.status !== 500) setTimeout(checkServer, 1000);
    } else if (useServerState.getState().down) void checkServer();
    return r;
  } catch (e) {
    if ((e as Error)?.name !== 'AbortError') { mark(name, true); if (name) useServerState.setState({ part: true }); setTimeout(checkServer, 1000); }
    throw e;
  }
};
