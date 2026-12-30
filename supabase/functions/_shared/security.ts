// Shared checks for the payment and admin functions. No remote imports, so it can be tested anywhere.

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
}

/** Signed-in user, or an error. `db` is a service-role client. */
export async function requireUser(req: Request, db: any) {
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) throw new Error('Missing authorization header');
  const { data, error } = await db.auth.getUser(token);
  if (error || !data?.user) throw new Error('Unauthorized');
  return data.user;
}

/** Whether this sign-in included the second step. Only for a token that requireUser has already checked. */
function usedSecondStep(req: Request) {
  try {
    const part = (req.headers.get('Authorization') ?? '').split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(part.padEnd(Math.ceil(part.length / 4) * 4, '='))).aal === 'aal2';
  } catch {
    return false;
  }
}

/** An admin whose role includes this area, and who entered the code if they have a second step. Needs security-fixes/31 and 47; without them nobody passes. */
export async function requireAdmin(req: Request, db: any, area: string) {
  const user = await requireUser(req, db);
  const { data, error } = await db.rpc('admin_has_area', { p_user: user.id, p_areas: [area] });
  if (error || data !== true) throw new Error('Your admin role does not include this area');
  if (!usedSecondStep(req)) {
    const step = await db.rpc('admin_has_second_step', { p_user: user.id });
    if (step.error || step.data !== false) throw new Error('Enter your sign-in code first');
  }
  return user;
}

export function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function hmacHex(hash: 'SHA-256' | 'SHA-512', secret: string, message: string) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function readSetting(db: any, key: string): Promise<any> {
  const { data, error } = await db.from('kv_settings').select('value').eq('key', key).maybeSingle();
  if (error) throw new Error(`Could not read setting ${key}`);
  const v = data?.value;
  if (typeof v === 'string' && /^\s*[{[]/.test(v)) return JSON.parse(v);
  return v ?? null;
}

/** Price of 1 NRT in `currency`. Refuses to guess: no price or no exchange rate means no sale. */
export async function nrtPrice(db: any, currency: string): Promise<number> {
  const usd = Number((await readSetting(db, 'token_config'))?.currentValue);
  if (!(usd > 0)) throw new Error('NRT price is not configured');
  if (currency === 'USD') return usd;
  const fx = Number((await readSetting(db, 'fx_rates'))?.[currency]);
  if (!(fx > 0)) throw new Error(`Payments in ${currency} are not available: no exchange rate is configured`);
  return usd * fx;
}

export const toMinor = (amount: number) => Math.round(amount * 100);

/** Works out the NRT for a purchase on the server. `amount_nrt` from the browser is only checked, never used. */
export async function quotePurchase(db: any, userId: string, body: any) {
  const currency = String(body.currency || 'NGN').toUpperCase();
  const amountFiat = toMinor(Number(body.amount_fiat)) / 100;
  if (!Number.isFinite(amountFiat) || amountFiat <= 0) throw new Error('Invalid amount');

  const { data: profile } = await db.from('users').select('country').eq('id', userId).maybeSingle();
  const c = profile?.country || 'Global';
  const code = c === 'Nigeria' ? 'NG' : c === 'USA' ? 'US' : c === 'UK' ? 'GB' : c;
  const { data: tax } = await db.from('country_tax_rates').select('tax_percentage')
    .eq('country_code', code).eq('is_active', true).maybeSingle();
  const taxPct = Number(tax?.tax_percentage) || 0;

  const price = await nrtPrice(db, currency);
  const amountNrt = Math.floor((amountFiat / (1 + taxPct / 100) / price) * 1e6) / 1e6;
  if (!(amountNrt > 0)) throw new Error('Amount is too small');
  // Never charge someone who was shown a clearly different number.
  const shown = Number(body.amount_nrt);
  if (shown > 0 && Math.abs(shown - amountNrt) / amountNrt > 0.02) {
    throw new Error('The price has changed. Refresh the page and try again.');
  }
  return { currency, amountFiat, amountNrt };
}

/**
 * Asks OPay directly whether a payment succeeded and credits it only if the amount and currency match
 * what we recorded. The callback body is never trusted, because OPay's documents disagree about how
 * callbacks are signed.
 */
export async function settleOpay(db: any, reference: string) {
  const { data: row, error } = await db.from('opay_payments')
    .select('reference, amount_fiat, currency, status').eq('reference', reference).maybeSingle();
  if (error) throw new Error('Could not read payment');
  if (!row) return { status: 'UNKNOWN', response: null };
  if (row.status === 'SUCCESS') return { status: 'SUCCESS', response: null };

  const merchantId = await readSetting(db, 'opay_merchant_id');
  const secretKey = await readSetting(db, 'opay_secret_key');
  if (!merchantId || !secretKey) throw new Error('OPay credentials not configured');
  const base = (await readSetting(db, 'opay_environment')) === 'production'
    ? 'https://api.opaycheckout.com' : 'https://sandboxapi.opaycheckout.com';

  const payload = JSON.stringify({ country: 'NG', reference });
  const res = await fetch(`${base}/api/v1/international/cashier/status`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${await hmacHex('SHA-512', String(secretKey), payload)}`,
      MerchantId: String(merchantId),
    },
    body: payload,
  });
  const response = await res.json();
  if (response?.code !== '00000' || !response.data) throw new Error(`OPay status check failed (${response?.code ?? res.status})`);

  const d = response.data;
  const map: Record<string, string> = { FAIL: 'FAIL', FAILED: 'FAIL', CLOSE: 'CLOSE', CLOSED: 'CLOSE' };
  if (d.status !== 'SUCCESS') {
    const status = map[d.status] ?? 'PENDING';
    await db.from('opay_payments').update({ status, updated_at: new Date().toISOString() })
      .eq('reference', reference).neq('status', 'SUCCESS');
    return { status, response };
  }

  if (d.reference !== reference || Number(d.amount?.total) !== toMinor(Number(row.amount_fiat)) || d.amount?.currency !== row.currency) {
    throw new Error(`OPay payment ${reference} does not match our record; not credited`);
  }
  const { error: rpcError } = await db.rpc('complete_opay_payment', {
    p_reference: reference,
    p_opay_transaction_id: String(d.transactionId ?? d.orderNo ?? ''),
    p_callback_payload: d,
  });
  if (rpcError) throw new Error(`Could not credit ${reference}: ${rpcError.message}`);
  return { status: 'SUCCESS', response };
}

/** The service, network or SP profile that owns an API key. Keys live in a table only the server can read. */
export async function findKeyOwner(db: any, kind: 'service' | 'network' | 'sp', apiKey: string, columns: string) {
  const idColumn = `${kind}_id`;
  const { data: key, error } = await db.from('provider_keys').select(idColumn).eq('api_key', apiKey).maybeSingle();
  if (error) throw new Error(`Key lookup failed: ${error.message}`);
  if (!key?.[idColumn]) return null;
  const table = kind === 'service' ? 'services' : kind === 'network' ? 'networks' : 'sp_profiles';
  const { data } = await db.from(table).select(columns).eq('id', key[idColumn]).maybeSingle();
  return data;
}
