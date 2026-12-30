-- What the live database has before our own tables: the same extensions in the same places.
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA public;
CREATE EXTENSION IF NOT EXISTS pg_cron;

-- Supabase opens every new table and function to all visitors. A saved structure lists what is open on live, but not
-- what is closed, so without these lines the closed money functions would be open here. The structure switches this
-- on again at its end, as on live. Do the same before you restore a backup into a new project.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated, service_role;
