import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { adminKey } from '../_shared/keys.ts';
import { settleOpay } from '../_shared/security.ts';

/**
 * OPay Callback Webhook Handler
 *
 * A callback only tells us which payment to look at. Whether it was paid, and how much, is always
 * confirmed with OPay's status API before anything is credited.
 */
serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 });
  }

  try {
    const body = await req.json().catch(() => null);
    const reference = body?.payload?.reference;
    if (body?.type !== 'transaction-status' || typeof reference !== 'string') {
      return new Response('OK', { status: 200 });
    }

    const supabase = createClient(Deno.env.get('SUPABASE_URL')!, adminKey());
    const { status } = await settleOpay(supabase, reference);
    console.log(`OPay callback for ${reference}: ${status}`);
    return new Response('OK', { status: 200 });
  } catch (error: any) {
    // An error status makes OPay retry, so a paid order is not lost.
    console.error('opay-callback error:', error.message);
    return new Response('Try again later', { status: 500 });
  }
});
