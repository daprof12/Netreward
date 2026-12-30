import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { canOpenPage } from '@/lib/adminAreas';
import { useAdminAccess } from '@/stores/useAdminAccess';
import { useLive } from '@/lib/liveSync';

const TODO = [
  { label: 'Security threats', to: '/admin/system', table: 'security_threats', status: ['open'] },
  { label: 'Errors in the apps', to: '/admin/system?tab=errors', table: 'app_errors', status: ['open'] },
  { label: 'KYC to review', to: '/admin/kyc', table: 'kyc_submissions', status: ['pending'] },
  { label: 'Withdrawals waiting', to: '/admin/withdrawals', table: 'withdrawal_requests', status: ['pending', 'processing', 'liquidity_failed'] },
  { label: 'Treasury accounts running low', to: '/admin/config/treasury', table: 'treasury_low', status: ['low'] },
  { label: 'Waitlist payments to confirm', to: '/admin/waitlist', table: 'waitlist_pre_purchases', status: ['pending'] },
  { label: 'Open support tickets', to: '/admin/support', table: 'support_tickets', status: ['open', 'in_progress'] },
  { label: 'Open P2P disputes', to: '/admin/p2p', table: 'p2p_disputes', status: ['open', 'investigating', 'escalated'] },
  { label: 'Unusual usage reports', to: '/admin/tracking', table: 'tracking_anomalies', status: ['open'] },
];

/** Work that waits for an admin, limited to their role, counted again every minute. `count` is null while loading or when it could not be read. */
export function useAdminTodo() {
  const areas = useAdminAccess(s => s.areas);
  const [counts, setCounts] = useState<Record<string, number | null>>({});
  const [loaded, setLoaded] = useState(false);
  const reload = useCallback(async () => {
    const mine = TODO.filter(t => canOpenPage(areas ?? [], t.to));
    const r = await Promise.all(mine.map(t => supabase.from(t.table).select('id', { count: 'exact', head: true }).in('status', t.status)));
    setCounts(Object.fromEntries(r.map((x, i) => [mine[i].to, x.error ? null : x.count ?? 0])));
    setLoaded(true);
  }, [areas]);
  useEffect(() => {
    void reload();
    const id = setInterval(() => { if (!document.hidden) void reload(); }, 60000);
    return () => clearInterval(id);
  }, [reload]);
  useLive(TODO.map((t) => t.table), () => void reload());
  return { items: TODO.filter(t => canOpenPage(areas ?? [], t.to)).map(t => ({ label: t.label, to: t.to, count: counts[t.to] ?? null })), loaded, reload };
}
