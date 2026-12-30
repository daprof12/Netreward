import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { adminKey } from '../_shared/keys.ts';
import { serve } from '../_shared/monitor.ts';
import { banksOf, checkName, namesAgree, type Bank } from '../_shared/bankCheck.ts';
import { corsHeaders, json, readSetting, requireUser } from '../_shared/security.ts';

/**
 * Bank accounts for cash withdrawals. { list: true } gives the banks of the person's country, from Paystack.
 * { bank_code, account_number, account_name } checks and saves an account. Only this function can save one
 * (security-fixes/42_bank_accounts.sql), so an account marked as checked really was. Everything else is saved with
 * the typed name, and the admin who pays sees that.
 */
const refuse = (error: string, status = 400) => json({ success: false, error }, status);

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const db = createClient(Deno.env.get('SUPABASE_URL')!, adminKey());
    const user = await requireUser(req, db).catch(() => null);
    if (!user) return refuse('Please sign in again.', 401);
    const body = await req.json().catch(() => null);

    const { data: person, error: personError } = await db.from('users').select('country').eq('id', user.id).maybeSingle();
    if (personError) throw new Error(`Reading the person: ${personError.message}`);
    const { data: country, error: countryError } = await db.rpc('country_code', { p_place: person?.country ?? '' });
    if (countryError) throw new Error(`country_code: ${countryError.message}`);
    // Sign-up saves a whole place, such as "Lagos, Lagos State, Nigeria".
    const place = String(person?.country ?? '').split(',').pop()!.trim();

    let banks: Bank[];
    try { banks = await banksOf(country); }
    catch (e) { console.error('Bank list:', (e as Error).message); return refuse('The list of banks could not be loaded. Please try again later.', 503); }
    const none = banks.length ? null : country
      ? `Cash withdrawals to a bank are not available in ${place} yet. Your NRT stays in your wallet.`
      : 'We do not know your country yet, so we cannot show your banks. Please contact support. Your NRT stays in your wallet.';
    if (body?.list === true) return json({ success: true, banks, message: none });
    if (none) return refuse(none);

    const number = String(body?.account_number ?? '').replace(/[\s-]/g, '').toUpperCase();
    const typed = String(body?.account_name ?? '').replace(/\s+/g, ' ').trim();
    const bank = banks.find((b) => b.code === String(body?.bank_code ?? ''));
    if (!bank) return refuse('Choose a bank from the list.');
    if (country === 'NG' && !/^\d{10}$/.test(number)) return refuse('A Nigerian account number has 10 digits.');
    if (!/^[A-Z0-9]{4,34}$/.test(number)) return refuse('Check the account number. Use only letters and digits.');
    if (typed.length < 2 || typed.length > 100 || !/\p{L}/u.test(typed)) return refuse('Write the name on the account.');

    // A checked account that is added again stays as it is.
    const { data: saved, error: savedError } = await db.from('user_payment_methods').select('*')
      .eq('user_id', user.id).eq('bank_country', country).eq('bank_code', bank.code).eq('account_number', number).maybeSingle();
    if (savedError) throw new Error(`Reading accounts: ${savedError.message}`);
    if (saved?.name_checked) return json({ success: true, account: saved });

    const { data: allowed, error: limitError } = await db.rpc('take_bank_check', { p_user: user.id });
    if (limitError) throw new Error(`take_bank_check: ${limitError.message}`);
    if (!allowed) return refuse('You tried too many accounts. Wait ten minutes and try again. If it still does not work, try again tomorrow.', 429);

    const key = String((await readSetting(db, 'paystack_config'))?.secretKey ?? '').trim();
    const check = await checkName(key, country, bank.code, number);
    if (check.state === 'refused') return refuse(`${bank.name} does not know this account number. Check the number and the bank.`);
    // The bank's name for the account is not shown: it may be a stranger's.
    if (check.state === 'checked' && !namesAgree(check.name, typed)) return refuse('The bank has another name for this account. Check the number and the name.');

    // Money only goes to an account of the verified person (45_device_rules_player_identity.sql). The withdrawal checks it again.
    const [{ data: rules, error: rulesError }, { data: match, error: matchError }] = await Promise.all([
      db.rpc('withdrawal_rules'), db.rpc('identity_match', { p_user: user.id, p_name: check.state === 'checked' ? check.name : typed }),
    ]);
    if (rulesError || matchError) throw new Error(`Identity check: ${(rulesError ?? matchError)!.message}`);
    if (rules.bank_identity && match === 'not_verified') return refuse('Verify your identity first. Your NRT stays in your wallet.', 403);
    if (rules.bank_identity && match === 'differs') return refuse('This account is not in your verified name. Add an account of your own.');

    const { data: account, error } = await db.from('user_payment_methods').upsert({
      user_id: user.id, bank_code: bank.code, bank_name: bank.name, bank_country: country, account_number: number,
      account_name: check.state === 'checked' ? check.name : typed, name_checked: check.state === 'checked',
    }, { onConflict: 'user_id,bank_country,bank_code,account_number' }).select('*').single();
    if (error) throw new Error(`Saving the account: ${error.message}`);
    return json({ success: true, account });
  } catch (e) {
    console.error('validate-bank-account:', (e as Error).message);
    return refuse('Something went wrong. Please try again later.', 500);
  }
});
