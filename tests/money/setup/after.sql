-- What `supabase db dump` leaves out, and the settings the tests count with.
SET search_path = public, extensions;

CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
ALTER ROLE authenticator SET pgrst.db_pre_request = 'public.security_check_request';

-- Example settings. They are chosen here so that a change on live never changes a test result.
INSERT INTO kv_settings (key, value) VALUES
  ('reward_config', '{"gbPerNrt": 2250, "nrtUsdValue": 0.005, "spCashbackPct": 10, "ispCashbackPct": 5, "storeCashbackPct": 5}'),
  ('token_config', '{"currentValue": 0.005}'),
  ('fx_rates', '{"NGN": 1500, "EUR": 0.92, "GBP": 0.79}'),
  ('maintenance_mode', '"false"'),
  ('paystack_config', '{"secretKey": "only-for-tests-paystack"}')
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;
DELETE FROM admin_treasury;
INSERT INTO admin_treasury (nrt_balance) VALUES (1000000);

-- Lets the tests prepare and check things directly. It exists only in this test database.
CREATE FUNCTION public.money_test_sql(q text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE r jsonb;
BEGIN
  EXECUTE 'WITH t AS (' || q || ') SELECT COALESCE(jsonb_agg(to_jsonb(t)), ''[]'') FROM t' INTO r;
  RETURN r;
END $$;
REVOKE ALL ON FUNCTION public.money_test_sql(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.money_test_sql(text) TO service_role;
