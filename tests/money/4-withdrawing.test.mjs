import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { countAll, nothingLost, person, balance, near, ok, refused, sql, one, atOnce, visitor, request, asUser } from './lib.mjs';

let admin;
before(async () => { await countAll(); admin = await person('admin'); });
after(nothingLost);
const ADDRESS = '4Nd1mBQtrMJVYVfKf2PJy9NZUZdTAsp7D4xWLs4gDB4T';
// Users add an account through our checking function, never directly.
const account = (c, name) => ({ user_id: c.uid, account_number: '0123456789', account_name: name, bank_name: 'Test Bank', bank_country: 'NG' });
const bank = async (c, name) => (await one`insert into user_payment_methods (user_id, account_number, account_name, bank_name, bank_country) values (${c.uid}, '0123456789', ${name}, 'Test Bank', 'NG') returning id`).id;
// 1 NRT = $0.005 = 7.5 naira in the test settings.
const toBank = (c, method, nrt, naira = nrt * 7.5) => c.rpc('request_fiat_withdrawal', { p_amount_nrt: nrt, p_payment_method_id: method, p_fiat_amount: naira, p_currency: 'NGN' });
const toSolana = (c, nrt) => c.rpc('request_crypto_withdrawal', { p_amount_nrt: nrt, p_crypto_address: ADDRESS });
const decide = (c, id, status) => c.rpc('admin_process_withdrawal', { p_withdrawal_id: id, p_status: status, p_reason: null });
const row = (id) => one`select status, processed_at, transaction_id from withdrawal_requests where id = ${id}`;
const ada = async (nrt = 100) => { const c = await person('user', { nrt, verified: 'Ada Obi' }); c.bank = await bank(c, 'ADA OBI'); return c; };

test('a bank withdrawal takes the NRT at once and waits for an admin', async () => {
  const c = await ada(), r = ok(await toBank(c, c.bank, 60));
  near(await balance(c), 40); assert.equal((await row(r.withdrawal_id)).status, 'pending');
});

test('nobody withdraws more than they have, nothing, or less than nothing', async () => {
  const c = await ada();
  refused(await toBank(c, c.bank, 100.01), /Insufficient balance/); refused(await toSolana(c, 100.01), /Insufficient balance/);
  for (const n of [0, -50]) { refused(await toBank(c, c.bank, n, 0), /Invalid|check/); refused(await toSolana(c, n), /Invalid|check/); }
  refused(await toSolana(c, 'NaN'), /./);
  near(await balance(c), 100);
});

test('withdrawals at the same moment cannot take the same NRT twice', async () => {
  const c = await ada();
  const done = (await atOnce(8, (i) => (i % 2 ? toBank(c, c.bank, 40) : toSolana(c, 40)), c)).filter((r) => !r.error);
  assert.equal(done.length, 2); near(await balance(c), 20);
});

test('the amount of money must follow the set rate', async () => {
  const c = await ada();
  refused(await toBank(c, c.bank, 10, 5000), /exchange rate has changed/);
  refused(await c.rpc('request_fiat_withdrawal', { p_amount_nrt: 10, p_payment_method_id: c.bank, p_fiat_amount: 1, p_currency: 'XYZ' }), /not available/);
  near(await balance(c), 100);
});

test('money only goes to a checked person, on an account in their own name', async () => {
  const c = await ada(), other = await ada(), unknown = await person('user', { nrt: 100 });
  refused(await c.from('user_payment_methods').insert(account(c, 'Ada Obi')), /permission denied/);
  await c.from('user_payment_methods').update({ account_name: 'John Musa' }).eq('id', c.bank);
  assert.equal((await one`select account_name n from user_payment_methods where id = ${c.bank}`).n, 'ADA OBI');
  refused(await toBank(c, await bank(c, 'John Musa'), 10), /not in your verified name/);
  refused(await toBank(unknown, await bank(unknown, 'Ada Obi'), 10), /Verify your identity/);
  refused(await toBank(c, other.bank, 10), /Invalid payment method/);
  refused(await visitor().rpc('request_fiat_withdrawal', { p_amount_nrt: 1, p_payment_method_id: c.bank, p_fiat_amount: 1, p_currency: 'NGN' }), /permission denied|Not authenticated/);
  for (const x of [c, unknown]) near(await balance(x), 100);
});

test('a refused withdrawal gives the NRT back once', async () => {
  const c = await ada(), { withdrawal_id: id } = ok(await toBank(c, c.bank, 60));
  assert.equal((await atOnce(5, () => decide(admin, id, 'rejected'), c)).filter((r) => !r.error).length, 1);
  refused(await decide(admin, id, 'completed'), /Only pending/);
  near(await balance(c), 100);
});

test('a paid withdrawal is final and its NRT goes to the treasury', async () => {
  const c = await ada(), { withdrawal_id: id } = ok(await toBank(c, c.bank, 60)), had = Number((await one`select nrt_balance n from admin_treasury`).n);
  ok(await decide(admin, id, 'completed'));
  refused(await decide(admin, id, 'rejected'), /Only pending/);
  near(await balance(c), 40); near((await one`select nrt_balance n from admin_treasury`).n, had + 60);
  assert.equal((await one`select status from transactions where id = ${(await row(id)).transaction_id}`).status, 'completed');
});

test('only an admin with this task decides, and nobody can change a request by hand', async () => {
  const c = await ada(), { withdrawal_id: id } = ok(await toBank(c, c.bank, 60)), helper = await person('admin');
  await sql`update admin_roles set role_name = 'Support', permissions = '["support"]' where user_id = ${helper.uid} returning id`;
  for (const x of [c, helper]) refused(await decide(x, id, 'rejected'), /Not authorized/);
  await c.from('withdrawal_requests').update({ status: 'rejected', amount_nrt: 1 }).eq('id', id);
  const direct = await c.from('withdrawal_requests').insert({ user_id: c.uid, amount_nrt: 500, amount_fiat: 0, currency: 'NRT', withdrawal_type: 'crypto', crypto_address: ADDRESS });
  assert.ok(direct.error, 'A request was made without taking any NRT');
  assert.equal((await row(id)).status, 'pending'); near(await balance(c), 40);
});

test('an admin who set up the authenticator app needs its code', async () => {
  const boss = await person('admin'), c = await ada(), { withdrawal_id: id } = ok(await toBank(c, c.bank, 60));
  await sql`insert into auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at) values (${randomUUID()}, ${boss.uid}, 'totp', 'verified', now(), now()) returning id`;
  refused(await decide(boss, id, 'completed'), /Not authorized/);
});

// ── Solana. The payment itself is not made here: only our own record of it is tested.
const begin = async (id) => (await one`select begin_crypto_payout(${id}, ${admin.uid}) r`).r;

test('a Solana withdrawal is sent once, also when two admins press the button', async () => {
  const c = await person('user', { nrt: 100 }), { withdrawal_id: id } = ok(await toSolana(c, 60));
  near(await balance(c), 40);
  refused(await decide(admin, id, 'completed'), /by sending the tokens/);
  const tries = await Promise.allSettled([begin(id), begin(id), begin(id)]), started = tries.filter((t) => t.status === 'fulfilled');
  assert.equal(started.length, 1);
  const { attempt, amount, address } = started[0].value;
  near(amount, 60); assert.equal(address, ADDRESS);
  await sql`select 1 ok from (select record_crypto_payout(${id}, ${attempt}, 'SIG1', 100)) x`;
  await assert.rejects(sql`select 1 ok from (select record_crypto_payout(${id}, ${attempt}, 'SIG2', 100) offset 0) x where x is not null`, /no longer current/);
  assert.deepEqual([(await begin(id)).state, (await begin(id)).signature], ['sent', 'SIG1']);   // checks the first payment, never a second one
  refused(await decide(admin, id, 'rejected'), /Only pending/);
  await sql`select finish_crypto_payout(${id}, 'SIG1')::text ok`;
  assert.equal((await row(id)).status, 'completed'); near(await balance(c), 40);
});

test('the history follows a Solana withdrawal: waiting, paid or refused', async () => {
  const line = async (c) => (await sql`select t.status, t.blockchain_signature s, t.description d from transactions t join wallets w on w.id = t.wallet_id where w.user_id = ${c.uid} and t.tx_type = 'withdrawal'`);
  const paid = await person('user', { nrt: 100 }), no = await person('user', { nrt: 100 });
  const a = ok(await toSolana(paid, 60)).withdrawal_id, b = ok(await toSolana(no, 60)).withdrawal_id;
  assert.deepEqual(await line(paid), [{ status: 'pending', s: null, d: 'Solana Withdrawal' }]);
  const { attempt } = await begin(a);
  await sql`select record_crypto_payout(${a}, ${attempt}, 'SIG3', 100)::text ok`; await sql`select finish_crypto_payout(${a}, 'SIG3')::text ok`;
  ok(await decide(admin, b, 'rejected'));
  assert.deepEqual(await line(paid), [{ status: 'completed', s: 'SIG3', d: 'Solana Withdrawal' }]);
  assert.deepEqual(await line(no), [{ status: 'rejected', s: null, d: 'Solana Withdrawal' }]);
  near(await balance(paid), 40); near(await balance(no), 100);
});

test('users cannot reach the Solana payout, and without a treasury key nothing is lost', async () => {
  const c = await person('user', { nrt: 100 }), { withdrawal_id: id } = ok(await toSolana(c, 60));
  refused(await c.rpc('begin_crypto_payout', { p_withdrawal_id: id, p_admin_id: admin.uid }), /permission denied/);
  refused(await c.rpc('finish_crypto_payout', { p_withdrawal_id: id, p_signature: 'x' }), /permission denied/);
  for (const headers of [{}, await asUser(c), await asUser(admin)]) {
    const r = await request('dispense-nrt', { body: { withdrawal_id: id }, headers });
    assert.ok(r.code >= 400, `dispense-nrt answered ${r.code}`);
  }
  assert.equal((await row(id)).status, 'pending');
  ok(await decide(admin, id, 'rejected')); near(await balance(c), 100);
});
