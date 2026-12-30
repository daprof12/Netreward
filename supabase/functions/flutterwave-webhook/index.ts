import { reportFault, serve } from '../_shared/monitor.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { adminKey } from '../_shared/keys.ts';
import { safeEqual } from '../_shared/security.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, verif-hash',
};

/**
 * Flutterwave Webhook Handler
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

    const signature = req.headers.get('verif-hash');
    const bodyText = await req.text();

    if (!signature) {
      console.error('Missing Flutterwave signature (verif-hash)');
      return new Response('Unauthorized', { status: 401 });
    }

    // Fetch secret key for signature verification
    const { data: configStr } = await supabase
      .from('kv_settings')
      .select('value')
      .eq('key', 'flutterwave_config')
      .single();

    let secretHash = '';
    let apiKey = '';
    if (configStr?.value) {
      const config = typeof configStr.value === 'string' ? JSON.parse(configStr.value) : configStr.value;
      secretHash = config.webhookSecret;
      apiKey = config.secretKey;
    }

    if (!secretHash || !apiKey) {
      console.error('Flutterwave webhook secret not configured');
      return new Response('Internal Server Error', { status: 500 });
    }

    if (!safeEqual(signature, secretHash)) {
      console.error('Flutterwave signature verification failed');
      return new Response('Unauthorized', { status: 401 });
    }

    const payload = JSON.parse(bodyText);
    
    // Flutterwave sends different events, we care about 'charge.completed'
    if (payload.event === 'charge.completed' && payload.data?.status === 'successful') {
      const { tx_ref, id: transactionId } = payload.data;

      // Flutterwave's header is a fixed password, not a signature of the body, so confirm with their API.
      const check = await fetch(`https://api.flutterwave.com/v3/transactions/${encodeURIComponent(String(transactionId))}/verify`, {
        headers: { Authorization: `Bearer ${apiKey}` },
      });
      const paid = (await check.json())?.data;
      if (!check.ok || !paid) return new Response('Could not verify payment', { status: 500 });

      const { data: row, error: rowError } = await supabase
        .from('flutterwave_payments').select('amount_fiat, currency').eq('reference', tx_ref).maybeSingle();
      if (rowError) return new Response('Database Error', { status: 500 });
      if (!row || paid.status !== 'successful' || paid.tx_ref !== tx_ref || paid.currency !== row.currency
          || !(Number(paid.amount) >= Number(row.amount_fiat))) {
        console.error(`Flutterwave payment ${tx_ref} does not match our record; not credited`);
        reportFault('flutterwave-webhook', 'A payment does not match our record, so it was not credited', tx_ref);
        return new Response('OK', { status: 200 });
      }
      
      const { data: rpcResult, error: rpcError } = await supabase
        .rpc('complete_flutterwave_payment', {
          p_reference: tx_ref,
          p_flutterwave_transaction_id: String(transactionId),
          p_callback_payload: payload.data,
        });

      if (rpcError) {
        console.error('Failed to complete Flutterwave payment RPC:', rpcError);
        return new Response('Database Error', { status: 500 });
      }
      
      console.log('Flutterwave payment completed successfully:', rpcResult);
    }

    return new Response('OK', { status: 200 });
  } catch (error: any) {
    console.error('flutterwave-webhook error:', error);
    return new Response('Internal Server Error', { status: 500 });
  }
});
