import { useCallback, useEffect, useRef, useState } from 'react';
import { useLive } from '@/lib/liveSync';
import { message } from '@/lib/treasury';

/** The server gives at most 1,000 rows per question. This asks again until it has them all, so totals and searches are complete. */
const PART = 1000, MOST = 20000;
type Answer = PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>;
export async function loadAll<T>(ask: (from: number, to: number) => Answer, most = MOST): Promise<T[]> {
  const all: T[] = [];
  for (let from = 0; from < most; from += PART) {
    const { data, error } = await ask(from, from + PART - 1);
    if (error) throw new Error(error.message);
    all.push(...((data ?? []) as T[]));
    if ((data ?? []).length < PART) break;
  }
  return all;
}
export const wasCut = (rows: unknown[] | null) => (rows?.length ?? 0) >= MOST;

/** Reads people in groups, because a long list of IDs does not fit in one address. */
export async function byIds<T extends { id: string }>(ids: (string | null | undefined)[], ask: (part: string[]) => Answer): Promise<Map<string, T>> {
  const want = [...new Set(ids.filter(Boolean) as string[])], out = new Map<string, T>();
  for (let i = 0; i < want.length; i += 100) {
    const { data, error } = await ask(want.slice(i, i + 100));
    if (error) throw new Error(error.message);
    for (const x of (data ?? []) as T[]) out.set(x.id, x);
  }
  return out;
}

/** Rows of an admin page. `live` names the tables that load the page again when they change. A late answer never replaces a newer one. */
export function useRows<T>(load: () => Promise<T[]>, live: string[] = []) {
  const [rows, setRows] = useState<T[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);
  const turn = useRef(0), ask = useRef(load);
  useEffect(() => { ask.current = load; });
  const reload = useCallback(async () => {
    const mine = ++turn.current;
    setBusy(true);
    try { const r = await ask.current(); if (mine === turn.current) { setRows(r); setError(''); } }
    catch (e) { if (mine === turn.current) setError(message(e)); }
    finally { if (mine === turn.current) setBusy(false); }
  }, []);
  useEffect(() => { void reload(); return () => { turn.current++; }; }, [reload]);
  useLive(live.length ? live : ['-'], () => void reload());
  return { rows, error, busy, reload, setRows };
}
export type Rows<T> = ReturnType<typeof useRows<T>>;

/** Some accounts hold a full address. The country is its last part. */
export const countryOf = (v?: string | null) => (v ?? '').split(',').pop()!.trim() || 'Unknown';
export const sum = <T,>(rows: T[], of: (r: T) => unknown) => rows.reduce((s, r) => s + (Number(of(r)) || 0), 0);
export const count = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
export const words = (s?: string | null) => { const t = (s ?? '').replace(/_/g, ' ').trim(); return t ? t[0].toUpperCase() + t.slice(1) : 'Unknown'; };
/** Where a usage report came from. */
const SOURCE: Record<string, string> = { sdk: 'Service', isp_sdk: 'Internet provider', extension: 'Browser add-on', android_service: 'Phone app' };
export const sourceName = (s?: string | null) => SOURCE[s ?? ''] ?? (s?.startsWith('gaming_') ? `Game (${words(s.slice(7))})` : words(s));
export const gigabytes = (gb: unknown) => { const n = Number(gb) || 0; return n === 0 ? '0 GB' : n < 0.001 ? 'under 1 MB' : n < 1 ? `${(n * 1000).toLocaleString('en-US', { maximumFractionDigits: 1 })} MB` : `${n.toLocaleString('en-US', { maximumFractionDigits: 2 })} GB`; };
