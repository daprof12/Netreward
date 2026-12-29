import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { adminKey } from '../_shared/keys.ts';
import { corsHeaders, json, requireAdmin, settleOpay } from '../_shared/security.ts';

/**
 * OPay Query Payment Status
 * Admin-callable function to verify a payment with OPay, and credit it if a callback was missed.
 */
serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabase = createClient(Deno.env.get('SUPABASE_URL')!, adminKey());
    await requireAdmin(req, supabase, 'payments');

    const body = await req.json();
    let reference = body.reference;
    if (!reference && body.order_no) {
      const { data } = await supabase.from('opay_payments').select('reference').eq('order_no', body.order_no).maybeSingle();
      reference = data?.reference;
    }
    if (!reference) throw new Error('Reference or order_no required');

    const { status, response } = await settleOpay(supabase, String(reference));
    return json({ success: true, status, opay_response: response });
  } catch (error: any) {
    console.error('opay-query-status error:', error.message);
    return json({ success: false, error: error.message }, 400);
  }
});
