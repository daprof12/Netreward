import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

/** The IDs of my payments to one merchant. Undefined while loading or when no merchant is chosen. */
export function usePaymentsTo(merchantId: string | null | undefined, userId: string | undefined) {
  const [ids, setIds] = useState<Set<string>>();
  useEffect(() => {
    setIds(undefined);
    if (!merchantId || !userId) return;
    let current = true;
    void supabase.from('scan2pay_sessions').select('transaction_id').eq('paid_by', userId).eq('merchant_id', merchantId).eq('status', 'completed')
      .then(({ data }) => { if (current) setIds(new Set((data ?? []).map((s) => s.transaction_id))); });
    return () => { current = false; };
  }, [merchantId, userId]);
  return ids;
}
