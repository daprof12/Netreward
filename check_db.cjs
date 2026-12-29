const { createClient } = require("@supabase/supabase-js");
const supabase = createClient("https://pmpeyfkbqipfnhokfksl.supabase.co", process.env.VITE_SUPABASE_PUBLISHABLE_KEY);

async function check() {
  const sql = "SELECT id, title, service_id, status FROM public.campaigns;";
  const { data, error } = await supabase.rpc("execute_sql", { sql });
  console.log("Campaigns:", data, error);
  process.exit(0);
}
check();
