import { serve } from '../_shared/monitor.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { adminKey } from '../_shared/keys.ts';

/**
 * Reads the exchange rates that the apps use to SHOW amounts in someone's own currency. Payments never use them: those use fx_rates, which only an
 * admin sets. Anybody may call this. It asks the outside service at most once in 20 hours and sends nothing but that question.
 */
const FROM = Deno.env.get('DISPLAY_RATES_URL') ?? 'https://open.er-api.com/v6/latest/USD';
const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

serve(async () => {
  const db = createClient(Deno.env.get('SUPABASE_URL')!, adminKey());
  const { data: now, error } = await db.from('display_rates').select('rates, read_at').single();
  if (error) return answer({ error: 'The rates could not be read.' }, 500);
  if (now.read_at && Date.now() - Date.parse(now.read_at) < 20 * 3600_000) return answer({ ok: true, fresh: true });
  const r = await fetch(FROM, { signal: AbortSignal.timeout(15_000) }).then((x) => x.json(), () => null);
  const rates: Record<string, number> = {};
  for (const [code, v] of Object.entries((r?.rates ?? {}) as Record<string, unknown>)) {
    const n = Number(v), old = Number(now.rates?.[code]);
    // A rate that jumps by more than five times is more likely a fault than the market.
    if (/^[A-Z]{3}$/.test(code) && Number.isFinite(n) && n > 0) rates[code] = old > 0 && (n / old > 5 || old / n > 5) ? old : n;
  }
  if (rates.USD !== 1 || Object.keys(rates).length < 100) return answer({ error: 'The rate service gave no usable answer.' }, 502);
  const { error: e } = await db.from('display_rates').update({ rates, read_at: new Date().toISOString() }).eq('id', true);
  return e ? answer({ error: 'The rates could not be saved.' }, 500) : answer({ ok: true, currencies: Object.keys(rates).length });
});
