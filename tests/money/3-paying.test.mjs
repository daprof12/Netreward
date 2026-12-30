import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { countAll, nothingLost, person, partner, give, balance, near, ok, refused, sql, one, atOnce, visitor, request, signature } from './lib.mjs';

let shop, buyer;
before(async () => { await countAll(); [shop, buyer] = [await partner({ nrt: 0 }), await person('user', { nrt: 1000 })]; });
after(nothingLost);
const order = async (body) => request('checkout-sessions', { body, headers: { 'x-sp-api-key': shop.key } });
const bill = async (amount, more = {}) => { const r = await order({ amount, currency: 'NRT', description: 'Test', ...more }); assert.equal(r.code, 200, JSON.stringify(r.body)); return r.body.id; };
const pay = (c, id, as = c) => c.rpc('process_scan2pay', { p_session_id: id, p_payer_id: as.uid });

// ── Checkout
test('a payment moves the exact amount from the buyer to the shop', async () => {
  const id = await bill(40), had = [await balance(buyer), await balance(shop)];
  ok(await pay(buyer, id));
  near(await balance(buyer), had[0] - 40); near(await balance(shop), had[1] + 40);
  const check = await request('checkout-sessions/' + id, { method: 'GET', headers: { 'x-sp-api-key': shop.key } });
  assert.equal(check.body.paid, true); near(check.body.amount_nrt, 40);
});

test('a price in dollars or naira is turned into NRT with the set rates', async () => {
  near((await order({ amount: 1, currency: 'USD' })).body.amount_nrt, 200);
  near((await order({ amount: 1500, currency: 'NGN' })).body.amount_nrt, 200);
  assert.equal((await order({ amount: 1, currency: 'XYZ' })).code, 400);
  for (const amount of [0, -5, 'NaN', null]) assert.equal((await order({ amount, currency: 'NRT' })).code, 400, `Amount ${amount}`);
  assert.equal((await request('checkout-sessions', { body: { amount: 5 }, headers: { 'x-sp-api-key': 'nr_live_' + 'x'.repeat(24) } })).code, 401);
});

test('a bill is paid once, also with eight taps at the same moment', async () => {
  const id = await bill(10), second = await person('user', { nrt: 50 }), had = await balance(buyer);
  const paid = (await atOnce(8, (i) => pay(i % 2 ? buyer : second, id), shop)).filter((r) => !r.error);
  assert.equal(paid.length, 1);
  near(await balance(buyer) + await balance(second), had + 50 - 10);
  refused(await pay(buyer, id), /no longer active/);
});

test('nobody pays with NRT they do not have, or with the wallet of someone else', async () => {
  const poor = await person('user', { nrt: 5 }), id = await bill(10);
  refused(await pay(poor, id), /Insufficient balance/);
  refused(await pay(poor, id, buyer), /mismatch/);
  refused(await pay(visitor(), id, buyer), /permission denied|Unauthorized/);
  refused(await poor.rpc('settle_scan2pay', { p_session_id: id, p_payer_id: buyer.uid }), /permission denied/);
  near(await balance(poor), 5);
});

test('six bills at the same moment cannot spend the same NRT twice', async () => {
  const c = await person('user', { nrt: 35 }), ids = [];
  for (let i = 0; i < 6; i++) ids.push(await bill(10));
  const paid = (await atOnce(6, (i) => pay(c, ids[i]), c)).filter((r) => !r.error);
  assert.equal(paid.length, 3); near(await balance(c), 5);
});

test('an old bill, a changed bill and a bill of your own are refused', async () => {
  const id = await bill(10); await give(shop, 20);
  refused(await pay(shop, id), /your own checkout/);
  await buyer.from('scan2pay_sessions').update({ amount_nrt: 0.01 }).eq('id', id);
  near((await one`select amount_nrt n from scan2pay_sessions where id = ${id}`).n, 10);
  await sql`update scan2pay_sessions set expires_at = now() - interval '1 minute' where id = ${id} returning id`;
  refused(await pay(buyer, id), /expired/);
});

// ── Buying NRT with money (Paystack)
const SECRET = 'only-for-tests-paystack';
const purchase = async (c, naira, nrt) => { const reference = 'T-' + randomUUID(); await sql`insert into paystack_payments (user_id, reference, amount_fiat, amount_nrt, currency, fee_fiat) values (${c.uid}, ${reference}, ${naira}, ${nrt}, 'NGN', 0) returning id`; return reference; };
const webhook = (reference, change = {}, secret = SECRET) => {
  const body = JSON.stringify({ event: 'charge.success', data: { reference, id: 1, amount: 150000, currency: 'NGN', status: 'success', ...change } });
  return request('paystack-webhook', { body, headers: { 'x-paystack-signature': signature('sha512', secret, body) } });
};

test('a confirmed purchase is credited once, from the treasury', async () => {
  const c = await person(), ref = await purchase(c, 1500, 200), had = Number((await one`select nrt_balance n from admin_treasury`).n);
  await atOnce(5, () => webhook(ref), c); await webhook(ref);
  near(await balance(c), 200);
  near((await one`select nrt_balance n from admin_treasury`).n, had - 200);
});

test('a false, smaller or unknown purchase message credits nothing', async () => {
  const c = await person(), ref = await purchase(c, 1500, 200);
  assert.equal((await webhook(ref, {}, 'guessed')).code, 401);
  await webhook(ref, { amount: 100 }); await webhook(ref, { currency: 'USD' }); await webhook(ref, { status: 'failed' }); await webhook('T-unknown');
  near(await balance(c), 0);
  refused(await c.rpc('complete_paystack_payment', { p_reference: ref, p_paystack_transaction_id: '1', p_callback_payload: {} }), /permission denied/);
  refused(await c.rpc('process_instant_purchase', { p_amount_nrt: 5, p_amount_fiat: 0, p_currency: 'NGN', p_provider_name: 'x' }), /permission denied/);
  refused(await c.rpc('process_instant_purchase', { p_amount_nrt: 5, p_amount_fiat: 0, p_fee_fiat: 0, p_currency: 'NGN', p_provider_name: 'x' }), /permission denied/);
});

// ── Trades between users
async function trade(nrt = 100) {
  const seller = await person('user', { nrt: 300, verified: 'Ada Obi' }), trader = await person();
  ok(await seller.from('payment_accounts').insert({ user_id: seller.uid, provider: 'Opay', account_name: 'Ada Obi', account_number: '0123456789' }));
  const offer = ok(await seller.from('p2p_offers').insert({ user_id: seller.uid, type: 'sell', nrt_amount: 300, price_per_nrt: 0.5, min_limit: 10, max_limit: 300, payment_methods: ['Opay'], status: 'active', country: 'NG' }).select('id').single()).id;
  const id = ok(await trader.rpc('create_p2p_order', { p_offer_id: offer, p_buyer_id: trader.uid, p_nrt_amount: nrt, p_fiat_amount: nrt / 2, p_payment_method: 'Opay' }));
  const set = (c, status) => c.from('p2p_orders').update({ status }).eq('id', id);
  return { seller, trader, id, set, release: (c) => c.rpc('release_p2p_escrow', { p_order_id: id }), cancel: (c) => c.rpc('cancel_p2p_order', { p_order_id: id }) };
}

test('a trade holds the NRT and gives it to the buyer once, only when the seller says so', async () => {
  const t = await trade();
  near(await balance(t.seller), 200); near(await balance(t.trader), 0);
  refused(await t.release(t.seller), /not in a releasable state/);
  ok(await t.set(t.seller, 'accepted')); ok(await t.set(t.trader, 'paid'));
  refused(await t.release(t.trader), /Only the seller/);
  assert.equal((await atOnce(5, () => t.release(t.seller), t.trader)).filter((r) => !r.error).length, 1);
  near(await balance(t.seller), 200); near(await balance(t.trader), 100);
});

test('a cancelled trade gives the NRT back once', async () => {
  const t = await trade();
  refused(await t.cancel(await person()), /./);
  assert.equal((await atOnce(5, () => t.cancel(t.trader), t.seller)).filter((r) => !r.error).length, 1);
  refused(await t.release(t.seller), /releasable/);
  near(await balance(t.seller), 300); near(await balance(t.trader), 0);
});
