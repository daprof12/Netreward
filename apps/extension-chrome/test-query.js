import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://pmpeyfkbqipfnhokfksl.supabase.co';
const SUPABASE_KEY = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

async function run() {
  const { data, error } = await supabase
    .from('campaigns')
    .select(`
      *,
      sp:sp_profiles (company_name, logo_url, users (display_name)),
      isp:isp_profiles (isp_name, logo_url, users (display_name)),
      svc:services (name, logo_url, category),
      net:networks (name, logo_url, category)
    `)
    .limit(2);

  if (error) console.error(error);
  else console.log(JSON.stringify(data, null, 2));
}

run();
