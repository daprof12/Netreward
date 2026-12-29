import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { adminKey, projectPublicKey } from '../_shared/keys.ts';
import { quotePurchase } from '../_shared/security.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = adminKey();
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    // Authenticate user
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) throw new Error('Missing authorization header');

    const { data: { user }, error: authError } = await createClient(
      supabaseUrl,
      projectPublicKey()
    ).auth.getUser(authHeader.replace('Bearer ', ''));

    if (authError || !user) throw new Error('Unauthorized');

    const body = await req.json();
    const { gateway_id, return_url, user_email, user_name } = body;
    if (!['paystack', 'flutterwave'].includes(gateway_id)) throw new Error('This payment method is not available yet');

    // The price is worked out here. The browser's NRT amount is never credited.
    const { currency, amountFiat: amount_fiat, amountNrt: amount_nrt } = await quotePurchase(supabase, user.id, body);

    // Fetch config for the requested gateway
    const configKey = `${gateway_id}_config`;
    const { data: configData } = await supabase
      .from('kv_settings')
      .select('value')
      .eq('key', configKey)
      .single();

    let config: any = {};
    if (configData?.value) {
      config = typeof configData.value === 'string' ? JSON.parse(configData.value) : configData.value;
    }

    if (!config || !config.enabled) {
      throw new Error(`Gateway ${gateway_id} is not enabled or not configured`);
    }

    const reference = `NRT-${gateway_id}-${user.id.slice(0, 8)}-${Date.now()}`;
    const amountInMinor = Math.round(amount_fiat * 100);

    if (gateway_id === 'paystack') {
      // 1. Create a transaction on Paystack
      const secretKey = config.secretKey;
      const callbackUrl = config.callbackUrl || return_url;
      
      const paystackRes = await fetch('https://api.paystack.co/transaction/initialize', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${secretKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          email: user_email || user.email,
          amount: amountInMinor,
          currency,
          reference,
          callback_url: callbackUrl,
          metadata: {
            user_id: user.id,
            amount_nrt
          }
        })
      });

      const paystackData = await paystackRes.json();
      if (!paystackData.status) throw new Error(`Paystack error: ${paystackData.message}`);

      // 2. Log in DB
      const { error: insertError } = await supabase.from('paystack_payments').insert({
        user_id: user.id,
        reference,
        amount_fiat,
        amount_nrt,
        currency,
        status: 'INITIAL',
      });
      // Without this record a completed payment could never be credited.
      if (insertError) throw new Error('Could not start the payment. Please try again.');

      return new Response(JSON.stringify({
        success: true,
        accessCode: paystackData.data.access_code,
        reference,
        checkoutUrl: paystackData.data.authorization_url, // fallback
        publicKey: config.publicKey
      }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      
    } else if (gateway_id === 'flutterwave') {
      // 1. Create a transaction on Flutterwave
      const secretKey = config.secretKey;
      const callbackUrl = config.callbackUrl || return_url;
      
      const fwRes = await fetch('https://api.flutterwave.com/v3/payments', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${secretKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          tx_ref: reference,
          amount: amount_fiat,
          currency,
          redirect_url: callbackUrl,
          customer: {
            email: user_email || user.email,
            name: user_name || 'NetReward User'
          },
          customizations: {
            title: 'NetReward Token Purchase',
            logo: 'https://netreward.app/icon-192.png'
          },
          meta: {
            user_id: user.id,
            amount_nrt
          }
        })
      });

      const fwData = await fwRes.json();
      if (fwData.status !== 'success') throw new Error(`Flutterwave error: ${fwData.message}`);

      // 2. Log in DB
      const { error: insertError } = await supabase.from('flutterwave_payments').insert({
        user_id: user.id,
        reference,
        amount_fiat,
        amount_nrt,
        currency,
        status: 'INITIAL',
      });
      // Without this record a completed payment could never be credited.
      if (insertError) throw new Error('Could not start the payment. Please try again.');

      return new Response(JSON.stringify({
        success: true,
        reference,
        checkoutUrl: fwData.data.link
      }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      
    }

    throw new Error(`Integration logic for ${gateway_id} not implemented in create-payment-intent`);

  } catch (error: any) {
    console.error('create-payment-intent error:', error);
    return new Response(JSON.stringify({
      success: false,
      error: error.message || 'Failed to create payment intent',
    }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
