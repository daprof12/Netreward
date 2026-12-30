import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { countAll, nothingLost, person, partner, campaign, join, use, report, unclaimed, balance, near, ok, refused, sql, atOnce, visitor } from './lib.mjs';

let owner, id;
const claim = (c, whose = c) => c.rpc('claim_all_rewards', { p_user_id: whose.uid });
const earner = async () => { const u = await person(); u.member = await join(u, owner, id); await report(owner, use(u.member)); return u; };   // 8.5 NRT to claim
before(async () => { await countAll(); owner = await partner(); id = await campaign(owner); });
after(nothingLost);

test('claiming moves the rewards to the balance', async () => {
  const u = await earner(), r = ok(await claim(u));
  near(r.net_amount, 8.5); near(await balance(u), 8.5); near(await unclaimed(u), 0);
  const [t] = await sql`select t.amount, t.status from transactions t join wallets w on w.id = t.wallet_id where w.user_id = ${u.uid} and t.tx_type = 'reward'`;
  near(t.amount, 8.5); assert.equal(t.status, 'completed');
});

test('rewards can be claimed once, also with eight taps at the same moment', async () => {
  const u = await earner();
  const paid = (await atOnce(8, () => claim(u), u)).filter((r) => r.data?.success);
  assert.equal(paid.length, 1);
  refused(await claim(u), /No rewards/);
  near(await balance(u), 8.5);
});

test('nobody can claim for someone else or without signing in', async () => {
  const u = await earner(), thief = await person();
  refused(await claim(thief, u), /only claim your own/);
  refused(await claim(visitor(), u), /permission denied|only claim your own/);
  near(await unclaimed(u), 8.5); near(await balance(thief), 0);
});

test('earning goes on after a claim', async () => {
  const u = await earner(); ok(await claim(u));
  await report(owner, use(u.member)); near(await unclaimed(u), 8.5);
  ok(await claim(u)); near(await balance(u), 17);
});

test('tax is taken off and written down', async () => {
  await sql`delete from country_tax_rates where country_code = 'GH' returning country_code`;
  await sql`insert into country_tax_rates (country_code, country_name, tax_percentage, tax_label, is_active) values ('GH', 'Ghana', 10, 'Test tax', true) returning country_code`;
  const u = await earner(); await sql`update users set country = 'GH' where id = ${u.uid} returning id`;
  const r = ok(await claim(u));
  near(r.tax_amount, 0.85); near(await balance(u), 7.65);
  const [t] = await sql`select gross_amount, tax_amount, net_amount from tax_deductions where user_id = ${u.uid}`;
  near(t.gross_amount, 8.5); near(t.tax_amount, 0.85); near(t.net_amount, 7.65);
});

test('the service gets its 10% when users claim, once', async () => {
  ok(await owner.rpc('collect_my_shares'));                       // start from zero
  const had = await balance(owner), u = await earner();
  ok(await claim(u)); near(await balance(owner), had + 1);
  await atOnce(5, () => owner.rpc('collect_my_shares'), owner); near(await balance(owner), had + 1);
  refused(await visitor().rpc('collect_my_shares'), /permission denied|Sign in/);
  refused(await owner.rpc('pay_shares', { p_owner: owner.uid, p_user: null, p_campaign: null }), /permission denied/);
});
