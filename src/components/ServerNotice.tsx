import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { CloudOff, Loader2 } from 'lucide-react';
import { catchUp } from '@/lib/liveSync';
import { checkServer, useServerState } from '@/lib/serverState';
import { useAuthStore } from '@/stores/useAuthStore';

/** Reads everything on screen again. `restart` also starts the page again, for lists that a page keeps to itself. */
async function readAgain(restart = false) {
  if (!(await checkServer())) return;
  useServerState.setState((s) => ({ part: false, round: restart ? s.round + 1 : s.round }));
  if (!useAuthStore.getState().profile) await useAuthStore.getState().refreshProfile();
  catchUp(0);
}

function Again({ restart, className }: { restart?: boolean; className: string }) {
  const [busy, setBusy] = useState(false);
  return <button type="button" disabled={busy} className={`${className} inline-flex items-center gap-1.5 disabled:opacity-60`} onClick={async () => { setBusy(true); await readAgain(restart); setBusy(false); }}>
    {busy && <Loader2 size={14} className="animate-spin" />}Try again</button>;
}

/** Says on every page that the server is not there or that something could not be read. Goes away by itself. */
export default function ServerNotice() {
  const down = useServerState((s) => s.down), part = useServerState((s) => s.part), { pathname } = useLocation();
  useEffect(() => { useServerState.setState({ part: false }); }, [pathname]);
  useEffect(() => {
    if (!down) return;
    const timer = setInterval(async () => { if (!document.hidden && await checkServer()) void readAgain(); }, 15_000);
    return () => clearInterval(timer);
  }, [down]);
  // Also when another request found out that the server is back.
  useEffect(() => useServerState.subscribe((s, o) => { if (o.down && !s.down) void readAgain(); }), []);
  if (!down && !part) return null;
  return (
    <div role="alert" className="sticky top-0 z-[10000] flex items-center gap-3 border-b border-amber-500/40 bg-amber-100 px-4 py-2.5 text-sm text-amber-950 dark:bg-amber-950 dark:text-amber-100">
      <CloudOff size={18} className="shrink-0" aria-hidden />
      <p className="min-w-0 flex-1"><b>{down ? 'We cannot reach NetReward.' : 'Part of this page did not load.'}</b> {down ? 'Amounts and lists can be old or missing. We keep trying.' : 'Amounts and lists can be missing.'}</p>
      <Again restart={!down} className="min-h-10 shrink-0 px-1 font-bold underline" />
    </div>
  );
}

/** Around a message such as "No orders yet": shows it only when the data was really read. `of`: the tables and functions it depends on. */
export function Loaded({ of, children }: { of: string; children: React.ReactNode }) {
  const bad = useServerState((s) => of.split(' ').some((n) => s.failed[n]));
  if (!bad) return <>{children}</>;
  return (
    <div role="alert" className="flex flex-col items-center justify-center gap-1 p-6 text-center">
      <CloudOff size={24} className="mb-1 text-text-secondary" aria-hidden />
      <p className="text-sm font-bold text-text-primary">This did not load</p>
      <p className="text-xs text-text-secondary">Check your connection, then try again.</p>
      <Again restart className="mt-1 min-h-10 px-4 text-sm font-bold text-accent-primary" />
    </div>
  );
}
