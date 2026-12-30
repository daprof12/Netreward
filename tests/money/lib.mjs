// Shared helpers for the money tests.
import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const URL_ = process.env.MONEY_URL, ANON = process.env.MONEY_ANON, SECRET = process.env.MONEY_SECRET;
if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(URL_ ?? '')) throw new Error('The money tests only run on a local database. Start them with: npm run test:money');

const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
export const visitor = () => createClient(URL_, ANON, options);
const server = createClient(URL_, SECRET, options);

/** Runs SQL as the database owner. Values are quoted: sql`select ${name} as n` */
export async function sql(parts, ...values) {
  const quote = (v) => (v == null ? 'NULL' : typeof v === 'number' || typeof v === 'boolean' ? String(v) : `'${String(typeof v === 'object' ? JSON.stringify(v) : v).replace(/'/g, "''")}'`);
  const { data, error } = await server.rpc('money_test_sql', { q: parts.reduce((a, p, i) => a + quote(values[i - 1]) + p) });
  if (error) throw new Error(`${error.message} in: ${parts.join('?').slice(0, 200)}`);
  return data;
}
export const one = async (...a) => (await sql(...a))[0];

/** The result of a call that must work. */
export function ok({ data, error }) {
  assert.equal(error, null, error?.message);
  assert.notEqual(data?.status, 'error', data?.message);
  return data;
}
/** A call that must be refused, for the right reason. */
export function refused({ data, error }, reason) {
  const why = error?.message ?? (data?.status === 'error' || data?.success === false ? data.message : null);
  assert.ok(why, `This should have been refused, but it answered: ${JSON.stringify(data)}`);
  assert.match(why, reason);
}
export const near = (a, b, what) => assert.ok(Math.abs(Number(a) - Number(b)) < 1e-5, `${what ?? 'Amount'}: expected ${b}, got ${a}`);

let given = 0;
const PASSWORD = 'Only-for-tests-1!';
/** A new signed-in person: uid, email and the usual Supabase client. */
export async function person(role = 'user', { nrt = 0, verified = null } = {}) {
  const c = visitor(), email = `${role}-${randomUUID().slice(0, 8)}@money.test`;
  const { data, error } = await c.auth.signUp({ email, password: PASSWORD, options: { data: { role: role === 'admin' ? 'user' : role, display_name: email.split('@')[0] } } });
  if (error) throw error;
  Object.assign(c, { uid: data.user.id, email });
  await sql`update users set country = 'NG' where id = ${c.uid} returning id`;
  if (role === 'admin') {
    await sql`update users set role = 'admin', active_role = 'admin' where id = ${c.uid} returning id`;
    await sql`insert into admin_roles (user_id, email, role_name, status, permissions) values (${c.uid}, ${email}, 'Owner', 'active', '["all"]') returning id`;
  }
  if (verified) {
    await sql`update users set kyc_user_status = 'verified' where id = ${c.uid} returning id`;
    await sql`insert into kyc_submissions (user_id, legal_name, status) values (${c.uid}, ${verified}, 'approved') returning id`;
  }
  if (nrt) await give(c, nrt);
  return c;
}
/** NRT from nowhere, for a test. It is counted, so nothingLost() still adds up. */
export async function give(c, nrt) {
  await sql`update wallets set nrt_balance = nrt_balance + ${nrt} where user_id = ${c.uid} returning id`;
  given += nrt;
}
export const balance = async (c) => Number((await one`select nrt_balance b from wallets where user_id = ${c.uid}`).b);
export const unclaimed = async (c) => Number((await one`select unclaimed_nrt b from wallets where user_id = ${c.uid}`).b);

/** Every NRT is somewhere: wallets, campaigns, rewards, shares, trades, withdrawals, tax or the treasury. */
async function everything() {
  return Number((await one`select
      (select coalesce(sum(nrt_balance + unclaimed_nrt), 0) from wallets)
    + (select coalesce(sum(escrow_nrt - budget_spent), 0) from campaigns where status in ('draft', 'active', 'paused') or (status = 'completed' and budget_spent >= escrow_nrt))
    + (select coalesce(sum(earned - paid), 0) from partner_shares)
    + (select coalesce(sum(nrt_amount), 0) from p2p_orders where escrow_locked)
    + (select coalesce(sum(amount_nrt), 0) from withdrawal_requests where status in ('pending', 'processing') or (status = 'completed' and withdrawal_type = 'crypto'))
    + (select coalesce(sum(tax_amount), 0) from tax_deductions)
    + (select coalesce(sum(nrt_balance), 0) from admin_treasury) as total`).total);
}
let start;
/** Call before the tests of a file. */
export const countAll = async () => { start = await everything(); given = 0; };
/** No NRT was made or lost since countAll(). */
export async function nothingLost() {
  const now = await everything(), change = now - start - given;
  assert.ok(Math.abs(change) < 1e-4, `${Math.abs(change)} NRT ${change > 0 ? 'came from nowhere' : 'disappeared'}`);
}

/**
 * Many calls at the same moment. With `wallet` that wallet is held for a moment first, so all calls are in the
 * middle of their work together. Without that, a missing lock would only show up by luck.
 */
export async function atOnce(n, f, wallet) {
  const hold = wallet && sql`select pg_sleep(1)::text s from (select id from wallets where user_id = ${wallet.uid} for update) w`;
  if (hold) await new Promise((r) => setTimeout(r, 250));
  const answers = await Promise.all(Array.from({ length: n }, (_, i) => f(i)));
  await hold;
  return answers;
}

/** A request to one of our server functions. */
export async function request(name, { method = 'POST', body, headers = {} } = {}) {
  const r = await fetch(`${URL_}/functions/v1/${name}`, { method, headers: { 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : body && JSON.stringify(body), signal: AbortSignal.timeout(60000) });
  const text = await r.text();
  if (/name resolution failed|invalid response was received from the upstream/.test(text)) throw new Error('The server for our functions has stopped. This is not a money fault. Docker probably has too little memory: stop other containers and run the tests again.');
  try { return { code: r.status, body: JSON.parse(text) }; } catch { return { code: r.status, body: text }; }
}
export const signature = (kind, secret, text) => createHmac(kind, secret).update(text).digest('hex');
export const asUser = async (c) => ({ authorization: `Bearer ${(await c.auth.getSession()).data.session.access_token}` });

/** A partner with a checked service, an API key and a signing secret. */
export async function partner({ nrt = 10000, category = 'Streaming' } = {}) {
  const c = await person('sp', { nrt });
  await sql`update users set kyc_sp_status = 'verified' where id = ${c.uid} returning id`;
  c.profile = (await one`select id from sp_profiles where user_id = ${c.uid}`).id;
  c.key = 'nr_live_' + randomUUID().replace(/-/g, '').slice(0, 24);
  c.service = ok(await c.from('services').insert({ sp_id: c.profile, name: 'Service ' + c.email, category, api_key: c.key, web_url: 'https://partner.example', country: 'Global' }).select('id').single()).id;
  await sql`update services set status = 'active', verified = true where id = ${c.service} returning id`;
  c.secret = ok(await c.rpc('create_signing_secret', { p_kind: 'service', p_id: c.service }));
  c.api = (path, body, change = {}) => {
    const text = JSON.stringify(body), time = String(Math.floor(Date.now() / 1000) + (change.seconds ?? 0));
    return request('tracking' + path, { body: change.body ?? text, headers: { 'x-sp-api-key': c.key, 'x-nrt-timestamp': time, 'x-hmac-sig': signature('sha256', change.secret ?? c.secret, `${time}.${text}`), ...change.headers } });
  };
  return c;
}
export const newCampaign = (c, more = {}) => c.rpc('create_campaign_with_escrow', {
  p_creator_id: c.uid, p_sp_id: c.profile ?? null, p_isp_id: null, p_service_id: c.service ?? null, p_network_id: null, p_store_id: null, p_title: 'Campaign ' + randomUUID().slice(0, 6),
  p_reward_rate_per_gb: 100, p_total_budget: 1000, p_start_date: new Date(Date.now() - 864e5).toISOString(), p_end_date: new Date(Date.now() + 30 * 864e5).toISOString(),
  p_is_recurring: false, p_country: 'Global', p_target_locations: [], p_is_featured: false, p_featured_fee_nrt: 0, p_custom_target_incentive_usd: null, ...more });
export const campaign = async (c, more) => ok(await newCampaign(c, more)).campaign_id;
/** Joins the campaign and links the account with a code, as a user does on the website. Returns the member ID. */
export async function join(c, owner, id) {
  ok(await c.from('user_campaigns').insert({ user_id: c.uid, campaign_id: id }));
  const { code } = ok(await c.rpc('create_link_code', { p_campaign_id: id }));
  const r = await owner.api('/link', { code });
  assert.equal(r.code, 200, JSON.stringify(r.body));
  return r.body.member_id;
}
/** One hour of use. 0.1 GB at 100 NRT per GB is 10 NRT. */
export const use = (member, more = {}) => ({ member_id: member, session_id: randomUUID(), bytes_up: 0, bytes_down: 1e8, duration_seconds: 3600, ...more });
export const report = async (owner, ...events) => (await owner.api('', { events })).body.results;
