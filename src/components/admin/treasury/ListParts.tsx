import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ui } from '@/lib/treasury';

/** Loads a list part by part. A newer question wins over an older answer that arrives late. */
export function useList<T>(ask: (limit: number, offset: number) => Promise<{ rows: T[]; total: number }>, key: string, page = 25) {
  const [state, setState] = useState<{ rows: T[]; total: number } | null>(null);
  const [error, setError] = useState('');
  const [more, setMore] = useState(false);
  const turn = useRef(0), latest = useRef(ask), shown = useRef(0);
  latest.current = ask; shown.current = state?.rows.length ?? 0;
  const run = useCallback(async (offset: number, limit = page) => {
    const mine = ++turn.current;
    setMore(offset > 0);
    try {
      const r = await latest.current(limit, offset);
      if (mine !== turn.current) return;
      setState(s => (offset && s ? { rows: [...s.rows, ...r.rows], total: r.total } : r)); setError('');
    } catch (e) { if (mine === turn.current) setError((e as Error).message); }
    finally { if (mine === turn.current) setMore(false); }
  }, [page]);
  useEffect(() => { const t = setTimeout(() => void run(0), 150); return () => clearTimeout(t); }, [key, run]);
  return { state, error, more, next: () => run(shown.current), again: () => run(0, Math.max(page, shown.current)) };
}

export function ListState({ error, loading, empty, retry }: { error: string; loading: boolean; empty: ReactNode; retry: () => void }) {
  if (error) return <div role="alert" className="p-8 text-center text-sm"><p className={ui.bad}>{error}</p><button className={`${ui.soft} mt-3`} onClick={retry}>Try again</button></div>;
  if (loading) return <div className="p-5 space-y-3" aria-label="Loading">{[0, 1, 2, 3].map(i => <div key={i} className="h-10 rounded-lg bg-bg-secondary animate-pulse" />)}</div>;
  return <div className="p-10 text-center text-sm text-text-secondary">{empty}</div>;
}

export function More({ shown, total, busy, next }: { shown: number; total: number; busy: boolean; next: () => void }) {
  return <div className="flex flex-wrap items-center justify-between gap-3 p-4 border-t border-glass-border text-sm text-text-secondary"><span>{shown.toLocaleString()} of {total.toLocaleString()}</span>{shown < total && <button className={ui.soft} disabled={busy} onClick={next}>{busy ? 'Loading' : 'Show more'}</button>}</div>;
}
