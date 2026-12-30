import { reportFault, serve } from '../_shared/monitor.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { adminKey } from '../_shared/keys.ts';
import { postOnce, RefusedAddress, signedHeaders } from '../_shared/webhook.ts';

// Sends the messages that are due in webhook_deliveries (security-fixes/26_merchant_webhooks.sql).
// Anyone can call this address, so the request is ignored: the database decides what is due, and reserves it for one sender.
serve(async () => {
  try {
    const supabase = createClient(Deno.env.get('SUPABASE_URL') ?? '', adminKey());
    // Set this only on a developer's computer. It allows http://host.docker.internal and nothing else.
    const allowLocalTest = Deno.env.get('WEBHOOK_LOCAL_TEST') === 'true';
    const stopAt = Date.now() + 40_000;

    while (Date.now() < stopAt) {
      const { data: due, error } = await supabase.rpc('claim_webhook_deliveries');
      if (error) throw new Error(`Could not read the delivery log: ${error.message}`);
      if (!due?.length) break;

      await Promise.all(due.map(async (d: any) => {
        let status: number | null = null;
        let problem = '';
        try {
          status = await postOnce(d.url, await signedHeaders(d.id, d.event, d.secret, d.body), d.body, { allowLocalTest });
          if (status >= 300 && status < 400) problem = 'The address redirects. Save the final address instead.';
          else if (status >= 400) problem = `The server answered ${status}`;
        } catch (e: any) {
          // Network errors can name internal addresses, so the merchant sees only our own words.
          const own = e instanceof RefusedAddress || /^(The name|The server)/.test(e?.message ?? '');
          problem = own ? e.message : 'Could not connect. Check the address and its certificate.';
          if (!own) console.error(`Delivery ${d.id}:`, e?.message);
        }
        const { error: saveError } = await supabase.rpc('finish_webhook_delivery', {
          p_id: d.id, p_attempt: d.attempt, p_ok: problem === '', p_response_status: status, p_error: problem || null,
        });
        if (saveError) { console.error(`Delivery ${d.id} was not recorded:`, saveError.message); reportFault('dispatch-merchant-webhook', `A sent message was not recorded: ${saveError.message}`, d.id); }
      }));
    }
    return new Response(JSON.stringify({ ok: true }), { headers: { 'Content-Type': 'application/json' } });
  } catch (error: any) {
    console.error('Error sending merchant messages:', error?.message);
    return new Response(JSON.stringify({ error: 'Could not send' }), { status: 500, headers: { 'Content-Type': 'application/json' } });
  }
});
