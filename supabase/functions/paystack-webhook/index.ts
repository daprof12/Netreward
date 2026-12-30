import { reportFault, serve } from '../_shared/monitor.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { adminKey } from '../_shared/keys.ts';
import { safeEqual, toMinor } from '../_shared/security.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

/**
 * Paystack Webhook Handler
 */
serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = adminKey();
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    const signature = req.headers.get('x-paystack-signature');
    const bodyText = await req.text();

    if (!signature) {
      console.error('Missing Paystack signature');
      return new Response('Unauthorized', { status: 401 });
    }

    // Fetch secret key for signature verification
    const { data: configStr } = await supabase
      .from('kv_settings')
      .select('value')
      .eq('key', 'paystack_config')
      .single();

    let secretKey = '';
    if (configStr?.value) {
      const config = typeof configStr.value === 'string' ? JSON.parse(configStr.value) : configStr.value;
      secretKey = config.secretKey || config.webhookSecret;
    }

    if (!secretKey) {
      console.error('Paystack secret key not configured');
      return new Response('Internal Server Error', { status: 500 });
    }

    // Verify HMAC-SHA512 signature
    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      'raw',
      encoder.encode(secretKey),
      { name: 'HMAC', hash: 'SHA-512' },
      false,
      ['sign']
    );

    const sigArray = await crypto.subtle.sign(
      'HMAC',
      key,
      encoder.encode(bodyText)
    );

    const computedHex = Array.from(new Uint8Array(sigArray))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');

    if (!safeEqual(computedHex, signature)) {
      console.error('Paystack signature verification failed');
      return new Response('Unauthorized', { status: 401 });
    }

    const payload = JSON.parse(bodyText);
    
    if (payload.event === 'charge.success') {
      const { reference, id: transactionId, amount, currency, status } = payload.data;

      // Credit only a payment we started, for exactly the amount we asked for.
      const { data: row, error: rowError } = await supabase
        .from('paystack_payments').select('amount_fiat, currency').eq('reference', reference).maybeSingle();
      if (rowError) return new Response('Database Error', { status: 500 });
      if (!row || status !== 'success' || Number(amount) !== toMinor(Number(row.amount_fiat)) || currency !== row.currency) {
        console.error(`Paystack payment ${reference} does not match our record; not credited`);
        reportFault('paystack-webhook', 'A payment does not match our record, so it was not credited', reference);
        return new Response('OK', { status: 200 });
      }
      
      const { data: rpcResult, error: rpcError } = await supabase
        .rpc('complete_paystack_payment', {
          p_reference: reference,
          p_paystack_transaction_id: String(transactionId),
          p_callback_payload: payload.data,
        });

      if (rpcError) {
        console.error('Failed to complete Paystack payment RPC:', rpcError);
        return new Response('Database Error', { status: 500 });
      }
      
      console.log('Paystack payment completed successfully:', rpcResult);
    }

    return new Response('OK', { status: 200 });
  } catch (error: any) {
    console.error('paystack-webhook error:', error);
    return new Response('Internal Server Error', { status: 500 });
  }
});
