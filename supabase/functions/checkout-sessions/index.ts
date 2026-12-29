import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { adminKey } from '../_shared/keys.ts';
import { findKeyOwner, nrtPrice } from '../_shared/security.ts';

// Where the web app with the payment page runs.
const APP_URL = (Deno.env.get('APP_URL') || 'https://netreward.online').replace(/\/$/, '');

serve(async (req) => {
  console.log(`[checkout-sessions] Request: ${req.method} ${req.url}`);

  const origin = req.headers.get('Origin') || '*';
  const corsHeaders = {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-sp-api-key',
    'Access-Control-Allow-Methods': 'POST, OPTIONS', // no GET: checking a payment is for servers, not web pages
    'Access-Control-Allow-Credentials': 'true',
  };

  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const reply = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  if (req.method !== 'POST' && req.method !== 'GET') return reply(405, { error: 'Use POST to ask for a payment and GET to check one' });

  try {
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      adminKey()
    );

    // 1. Extract API Key (from x-sp-api-key or Authorization)
    const apiKey = req.headers.get('x-sp-api-key') || 
                   req.headers.get('Authorization')?.replace('Bearer ', '');

    // The key goes into a database filter below, so allow only plain key characters.
    if (!apiKey || !/^[\w.-]{8,200}$/.test(apiKey)) {
      return new Response(JSON.stringify({ error: 'Missing or invalid API key' }), { 
        status: 401, 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
      });
    }

    // 2. Lookup Service/SP
    let merchantUserId: string | null = null;
    let serviceName = 'NetReward Checkout';
    let spEmail = '';
    let spName = '';
    let merchantDisplayName = 'Merchant';
    // Set when the key belongs to one service or network. Other keys stand for the whole merchant.
    let serviceId: string | null = null;
    let networkId: string | null = null;

    // First check the new sp_api_keys table (Centralized Keys)
    const { data: centralKey } = await supabase
      .from('sp_api_keys')
      .select('sp_email, sdk_key, payment_key, status')
      .or(`sdk_key.eq.${apiKey},payment_key.eq.${apiKey}`)
      .maybeSingle();

    if (centralKey && centralKey.status && centralKey.status !== 'active') {
      return new Response(JSON.stringify({ error: 'This API key is not active' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }

    if (centralKey) {
      // Find the SP profile by email
      const { data: userRecord } = await supabase
        .from('users')
        .select('id, sp_profiles(id, company_name)')
        .eq('email', centralKey.sp_email)
        .maybeSingle();

      if (userRecord) {
        merchantUserId = userRecord.id;
        spEmail = centralKey.sp_email;
        spName = (userRecord.sp_profiles as any)?.[0]?.company_name || 'Service Provider';
        // Prefer display_name over company_name for merchant display
        const { data: userProfile } = await supabase
          .from('users')
          .select('display_name')
          .eq('id', userRecord.id)
          .maybeSingle();
        merchantDisplayName = userProfile?.display_name || spName;
        serviceName = spName;
      }
    }

    // Fallback: Check the legacy services/sp_profiles tables if not found in centralized table
    if (!merchantUserId) {
      // Check services table (Legacy SDK key)
      const service = await findKeyOwner(supabase, 'service', apiKey, 'id, sp_id, store_id, name');

      if (service) {
        // A service belongs to a provider or to a store.
        const { data: spData } = service.sp_id
          ? await supabase.from('sp_profiles').select('user_id, company_name, users!user_id(email)').eq('id', service.sp_id).maybeSingle()
          : await supabase.from('store_profiles').select('user_id, company_name:store_name, users!user_id(email)').eq('id', service.store_id).maybeSingle();

        merchantUserId = spData?.user_id || null;
        serviceId = service.id;
        serviceName = service.name;
        spName = spData?.company_name || '';
        spEmail = (spData?.users as any)?.email || '';
      } else {
        // Check sp_profiles table (Legacy Payment API key)
        const spData = await findKeyOwner(supabase, 'sp', apiKey, 'user_id, company_name, users!user_id(email)');
        
        if (spData) {
          merchantUserId = spData.user_id;
          serviceName = spData.company_name;
          spName = spData.company_name;
          spEmail = (spData?.users as any)?.email || '';
        } else {
          const network = await findKeyOwner(supabase, 'network', apiKey, 'id, isp_id, name');
          if (network) {
            const { data: ispData } = await supabase
              .from('isp_profiles')
              .select('user_id, isp_name, users!user_id(email)')
              .eq('id', network.isp_id)
              .maybeSingle();
            merchantUserId = ispData?.user_id || null;
            networkId = network.id;
            serviceName = network.name;
            spName = ispData?.isp_name || '';
            spEmail = (ispData?.users as any)?.email || '';
          }
        }
      }
    }

    if (!merchantUserId) {
      return new Response(JSON.stringify({ error: 'Invalid API key' }), { 
        status: 401, 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
      });
    }

    // Check a payment: GET /checkout-sessions/<session id>. A session that belongs to someone else, or to another service
    // or network of the same merchant, gets the same answer as one that does not exist.
    if (req.method === 'GET') {
      const id = new URL(req.url).pathname.split('/').filter(Boolean).pop() ?? '';
      if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return reply(400, { error: 'Put the session ID at the end of the address' });
      const { data: s, error } = await supabase
        .from('scan2pay_sessions')
        .select('id, status, amount_nrt, description, metadata, transaction_id, is_subscription, billing_interval, subscription_id, created_at, expires_at, paid_at, service_id, network_id')
        .eq('id', id)
        .eq('merchant_id', merchantUserId)
        .maybeSingle();
      if (error) throw new Error(`Could not read the session: ${error.message}`);
      const named = s?.service_id || s?.network_id;
      const wholeMerchant = !serviceId && !networkId;
      if (!s || (named && !wholeMerchant && named !== (serviceId ?? networkId))) return reply(404, { error: 'Payment not found' });
      const { service_id: _s, network_id: _n, ...payment } = s;
      const expired = s.status === 'pending' && new Date(s.expires_at).getTime() < Date.now();
      // For a subscription, also say whether the customer may use it now.
      let subscription = null;
      if (s.is_subscription && s.status === 'completed') {
        const q = supabase.from('user_subscriptions').select('id, status, auto_renew, billing_interval, amount_nrt, next_renewal_at').eq('merchant_id', merchantUserId);
        const { data: sub } = await (s.subscription_id ? q.eq('id', s.subscription_id) : q.eq('session_id', s.id)).maybeSingle();
        // While a late payment is being retried (3 days) the customer keeps access.
        if (sub) subscription = { id: sub.id, status: sub.status, auto_renew: sub.auto_renew, billing_interval: sub.billing_interval, amount_nrt: Number(sub.amount_nrt),
          paid_until: sub.next_renewal_at, has_access: sub.status === 'past_due' || new Date(sub.next_renewal_at).getTime() > Date.now() };
      }
      return reply(200, { ...payment, subscription, amount_nrt: Number(s.amount_nrt), status: expired ? 'expired' : s.status, paid: s.status === 'completed' });
    }

    // 2.5 Ensure Integration exists in checkout_integrations for Admin Dashboard
    try {
      const { data: existingInt } = await supabase
        .from('checkout_integrations')
        .select('id')
        .eq('service_name', serviceName)
        .maybeSingle();

      if (!existingInt) {
        await supabase.from('checkout_integrations').insert({
          sp_name: spName,
          sp_email: spEmail,
          service_name: serviceName,
          category: 'Other',
          status: 'active',
          volume_nrt: 0,
          tx_count: 0
        });
      }
    } catch (e) {
      console.error('Failed to register integration:', e);
    }

    // 3. Parse Request Body
    const body = await req.json();
    const amount = body.amount ?? body.totalAmount;
    const { currency = 'USD', description, success_url, cancel_url } = body;
    const given = body.metadata && typeof body.metadata === 'object' && !Array.isArray(body.metadata) ? body.metadata : {};
    const metadata = body.order_id != null ? { ...given, order_id: String(body.order_id).slice(0, 200) } : given;
    if (JSON.stringify(metadata).length > 4000) return reply(400, { error: 'metadata is too large (4,000 characters at most)' });
    if (body.billing_interval != null && !['week', 'month', 'year'].includes(body.billing_interval)) return reply(400, { error: 'billing_interval must be week, month or year' });

    if (!Number.isFinite(Number(amount)) || Number(amount) <= 0) {
      return new Response(JSON.stringify({ error: 'Valid amount is required' }), { 
        status: 400, 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
      });
    }

    // 4. Convert Amount to NRT
    let nrtAmount = Number(amount);
    if (currency !== 'NRT') {
      try {
        nrtAmount = Number((Number(amount) / await nrtPrice(supabase, String(currency).toUpperCase())).toFixed(6));
      } catch (e: any) {
        return new Response(JSON.stringify({ error: e.message }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        });
      }
    }

    // 5. Create Session
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    const { data: session, error: sessionError } = await supabase
      .from('scan2pay_sessions')
      .insert({
        merchant_id: merchantUserId,
        service_id: serviceId,
        network_id: networkId,
        amount_nrt: nrtAmount,
        description: description || `Payment to ${serviceName}`,
        status: 'pending',
        expires_at: expiresAt,
        metadata: metadata,
        success_url: success_url,
        cancel_url: cancel_url,
        is_subscription: body.is_subscription === true,
        billing_interval: body.is_subscription === true ? body.billing_interval ?? 'month' : null,
      })
      .select('id')
      .single();

    if (sessionError) {
      console.error('Session creation error:', sessionError);
      return new Response(JSON.stringify({ error: 'Failed to create session' }), { 
        status: 500, 
        headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
      });
    }

    // 6. Increment Transaction Count in checkout_integrations
    try {
      await supabase.rpc('increment_integration_tx', { 
        p_service_name: serviceName, 
        p_status: 'pending' 
      });
    } catch (e) {
      console.error('Failed to update integration stats:', e);
    }

    return new Response(JSON.stringify({
      id: session.id,
      checkout_url: `${APP_URL}/pay?session=${session.id}`,
      status: 'pending',
      amount_nrt: nrtAmount,
      expires_at: expiresAt,
      merchant_name: merchantDisplayName,
      qr_payload: JSON.stringify({
        sessionId: session.id,
        merchantId: merchantUserId,
        amountNrt: nrtAmount,
        ref: session.id,
        exp: expiresAt
      })
    }), { 
      status: 200, 
      headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
    });

  } catch (err) {
    console.error('Unexpected error:', err);
    return new Response(JSON.stringify({ error: 'Internal server error' }), { 
      status: 500, 
      headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
    });
  }
});
