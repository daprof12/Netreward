import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { countAll, nothingLost, person, partner, campaign, newCampaign, join, use, report, unclaimed, balance, near, ok, refused, sql, one, atOnce, visitor, request, asUser } from './lib.mjs';

let owner, user, main, member;
const spent = async (id) => Number((await one`select budget_spent n from campaigns where id = ${id}`).n);
const status = async (id) => (await one`select status::text s from campaigns where id = ${id}`).s;
before(async () => {
  await countAll();
  [owner, user] = [await partner(), await person()];
  main = await campaign(owner);
  member = await join(user, owner, main);
});
after(nothingLost);

test('a campaign holds its budget, and nobody can spend more than they have', async () => {
  near(await balance(owner), 9000);
  refused(await newCampaign(owner, { p_total_budget: 9000.01 }), /Insufficient NRT/);
  for (const bad of [-5, 0, 'NaN', 'Infinity']) refused(await newCampaign(owner, { p_total_budget: bad }), /must be positive|invalid/i);
  refused(await newCampaign(user, { p_creator_id: owner.uid }), /cannot spend from another/);
  refused(await newCampaign(user, { p_sp_id: owner.profile }), /your own business/);
  near(await balance(owner), 9000);
});

test('two campaigns at the same moment cannot spend the same NRT', async () => {
  const p = await partner({ nrt: 1000 });
  const made = (await atOnce(5, () => newCampaign(p), p)).filter((r) => r.data?.status === 'success');
  assert.equal(made.length, 1);
  near(await balance(p), 0);
});

test('one hour of use pays 85% to the user, 10% to the service and 5% to the network', async () => {
  const [r] = await report(owner, use(member));
  assert.equal(r.status, 'success');
  near(await unclaimed(user), 8.5);
  near(await spent(main), 10);
  const shares = await sql`select kind, earned from partner_shares where campaign_id = ${main} order by kind`;
  assert.deepEqual(shares.map((s) => [s.kind, Number(s.earned)]), [['isp', 0.5], ['sp', 1]]);
});

test('the same session is paid once, also when it arrives five times at the same moment', async () => {
  const e = use(member), start = await spent(main);
  await atOnce(5, () => report(owner, e), user);
  await report(owner, e, e);
  near(await spent(main), start + 10);
});

test('a report without a correct signature is refused and pays nothing', async () => {
  const start = await spent(main), events = { events: [use(member)] };
  for (const [what, change] of Object.entries({
    'wrong secret': { secret: 'nrs_wrong' },
    'changed after signing': { body: JSON.stringify({ events: [use(member, { bytes_down: 9e9 })] }) },
    'ten minutes old': { seconds: -600 },
    'no signature': { headers: { 'x-hmac-sig': '' } },
    'unknown key': { headers: { 'x-sp-api-key': 'nr_live_' + 'x'.repeat(24) } },
  })) {
    const r = await owner.api('', events, change);
    assert.ok(r.code >= 400 && r.code < 500, `${what}: answered ${r.code}`);
  }
  near(await spent(main), start);
});

test('a partner cannot report for the members of another partner', async () => {
  const other = await partner(), start = await spent(main);
  const [r] = await report(other, use(member));
  assert.equal(r.status, 'error');
  near(await spent(main), start);
});

test('users cannot pay themselves', async () => {
  const had = [await unclaimed(user), await balance(user)];
  const device = (await one`select device_id d from member_links where id = ${member}`).d;
  const closed = /permission denied/;
  refused(await user.rpc('process_tracking_batch', { p_events: [] }), closed);
  refused(await user.rpc('process_tracking_report', { p_device_id: device, p_campaign_id: main, p_session_id: 'x', p_bytes_up: 0, p_bytes_down: 1e8, p_duration_seconds: 3600, p_session_start: null, p_session_end: null }), closed);
  refused(await user.rpc('add_nrt_to_wallet', { p_user_id: user.uid, p_amount: 5 }), closed);
  refused(await user.rpc('settle_campaign', { p_campaign: main, p_status: 'completed' }), closed);
  for (const change of [{ nrt_balance: 1e6 }, { unclaimed_nrt: 1e6 }]) await user.from('wallets').update(change).eq('user_id', user.uid);
  await user.from('user_campaigns').update({ unclaimed_nrt: 1e6 }).eq('user_id', user.uid);
  await owner.from('campaigns').update({ escrow_nrt: 1e6, budget_spent: 0, total_budget: 1e6 }).eq('id', main);
  near(await unclaimed(user), had[0]); near(await balance(user), had[1]);
  near((await one`select unclaimed_nrt n from user_campaigns where user_id = ${user.uid} and campaign_id = ${main}`).n, had[0]);
  near((await one`select escrow_nrt n from campaigns where id = ${main}`).n, 1000);
});

test('the browser extension only earns for the devices of the person who is signed in', async () => {
  const thief = await person(), had = await unclaimed(user), start = await spent(main);
  const device = (await one`select device_id d from member_links where id = ${member}`).d;
  const event = { device_id: device, device_fingerprint: 'member:' + member, campaign_id: main, session_id: randomUUID(), bytes_up: 0, bytes_down: 1e8, duration_seconds: 3600 };
  await request('tracking', { body: { events: [event] }, headers: await asUser(thief) });
  const nobody = await request('tracking', { body: { events: [event] } });
  assert.ok(nobody.code >= 400, `Without signing in it answered ${nobody.code}`);
  near(await unclaimed(user), had); near(await unclaimed(thief), 0); near(await spent(main), start);
  await request('tracking', { body: { events: [event] }, headers: await asUser(user) });
  near(await unclaimed(user), had + 8.5, 'The same report from the person who owns the device');
});

test('downloads are recorded but earn nothing', async () => {
  const start = await spent(main);
  const [r] = await report(owner, use(member, { activity: 'download' }));
  assert.equal(r.status, 'recorded');
  // Far more data than watching needs counts as a download too.
  await report(owner, use(member, { bytes_down: 5e10, duration_seconds: 600 }));
  near(await spent(main), start);
});

test('the daily limit stops one person from earning without end', async () => {
  const p = await partner({ nrt: 100000 }), u = await person(), id = await campaign(p, { p_total_budget: 100000 }), m = await join(u, p, id);
  // Streaming: 3 GB an hour, 8 hours and 15 GB a day. 20 reports of an hour with 2.5 GB is 50 GB.
  for (let i = 0; i < 4; i++) await report(p, ...Array.from({ length: 5 }, () => use(m, { bytes_down: 2.5e9 })));
  const paid = await spent(id);
  assert.ok(paid > 0 && paid <= 15 * 100 + 1e-5, `15 GB a day at 100 NRT is at most 1500 NRT, but ${paid} NRT was paid`);
});

test('a campaign never pays more than its budget', async () => {
  const p = await partner(), id = await campaign(p, { p_total_budget: 25 }), people = await atOnce(5, () => person());
  const members = [];
  for (const u of people) members.push(await join(u, p, id));
  await Promise.all(members.map((m) => report(p, use(m))));     // 5 x 10 NRT at the same moment
  near(await spent(id), 25);
  assert.equal(await status(id), 'completed');
  await report(p, use(members[0]));
  near(await spent(id), 25);
});

test('a suspended user and a blocked device earn nothing', async () => {
  const u = await person(), m = await join(u, owner, main), start = await spent(main);
  await sql`update users set status = 'suspended' where id = ${u.uid} returning id`;
  await report(owner, use(m));
  await sql`update users set status = 'active' where id = ${u.uid} returning id`;
  await sql`update devices set trust = 'blocked' where user_id = ${u.uid} returning id`;
  await report(owner, use(m));
  near(await unclaimed(u), 0); near(await spent(main), start);
});

test('a finished campaign returns what is left once, to its owner only', async () => {
  const p = await partner({ nrt: 1000 }), u = await person(), id = await campaign(p), m = await join(u, p, id);
  await report(p, use(m));
  refused(await u.rpc('stop_campaign', { p_user_id: u.uid, p_campaign_id: id }), /do not own/i);
  refused(await u.rpc('stop_campaign', { p_user_id: p.uid, p_campaign_id: id }), /Unauthorized/i);
  refused(await visitor().rpc('stop_campaign', { p_user_id: p.uid, p_campaign_id: id }), /permission denied|Unauthorized/i);
  const stops = await atOnce(4, () => p.rpc('stop_campaign', { p_user_id: p.uid, p_campaign_id: id }), p);
  assert.equal(stops.filter((r) => !r.error).length, 1);
  near(await balance(p), 990 + 1, 'The 990 NRT that were left, and 1 NRT of the service share');
  await report(p, use(m));
  near(await unclaimed(u), 8.5, 'Earned before the end');
});

test('a campaign past its end date is closed by the timer and returns the rest', async () => {
  const p = await partner({ nrt: 1000 }), id = await campaign(p);
  await sql`update campaigns set start_date = now() - interval '9 days', end_date = now() - interval '3 days' where id = ${id} returning id`;
  await sql`select close_ended_campaigns()`; await sql`select close_ended_campaigns()`;
  near(await balance(p), 1000);
  assert.equal(await status(id), 'completed');
});
