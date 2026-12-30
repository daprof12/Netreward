import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { sql } from './lib.mjs';

const LIST = new URL('./setup/open-functions.txt', import.meta.url);

/**
 * Supabase opens every new function to all visitors, so forgetting one REVOKE can give money away.
 * This compares what is open with the approved list. If you opened a function on purpose, add it to the list:
 *   npm run test:money -- --again --approve
 */
test('only the approved database functions are open to visitors and users', async () => {
  const open = (await sql`select case when has_function_privilege('anon', p.oid, 'execute') then 'everyone ' else 'signed-in ' end || p.oid::regprocedure::text f
    from pg_proc p where pronamespace = 'public'::regnamespace and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))
      and prorettype <> 'trigger'::regtype and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')`).map((r) => r.f).sort();
  if (process.env.MONEY_APPROVE) return fs.writeFileSync(LIST, open.join('\n') + '\n');
  const approved = fs.readFileSync(LIST, 'utf8').split(/\r?\n/).filter(Boolean);
  assert.deepEqual(open.filter((f) => !approved.includes(f)), [], 'Open, but not on the approved list');
});

test('every table has its access rules switched on', async () => {
  const off = await sql`select relname from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'p') and not relrowsecurity
    and (has_table_privilege('anon', oid, 'select, insert, update, delete') or has_table_privilege('authenticated', oid, 'select, insert, update, delete'))`;
  assert.deepEqual(off, []);
});

test('users cannot write to the tables that hold money', async () => {
  const open = await sql`select tablename t, policyname p, cmd from pg_policies where schemaname = 'public' and cmd in ('INSERT', 'UPDATE', 'DELETE', 'ALL')
    and tablename in ('transactions', 'partner_shares', 'admin_treasury', 'withdrawal_requests', 'tax_deductions', 'device_data_sessions', 'paystack_payments', 'p2p_order_accounts')
    and coalesce(qual, '') || coalesce(with_check, '') !~ 'admin'`;
  assert.deepEqual(open, []);
});
