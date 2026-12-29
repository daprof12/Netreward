import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { adminKey } from '../_shared/keys.ts';
import { requireAdmin } from '../_shared/security.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseKey = adminKey();
    const supabase = createClient(supabaseUrl, supabaseKey);

    try {
      await requireAdmin(req, supabase, 'crm');
    } catch (e: any) {
      return new Response(JSON.stringify({ error: e.message }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { job_id, platform } = await req.json();

    if (!job_id) {
      return new Response(JSON.stringify({ error: 'job_id is required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Update job status to running
    await supabase.from('crm_scrape_jobs').update({
      status: 'running',
      started_at: new Date().toISOString(),
    }).eq('id', job_id);

    // Fetch the job details
    const { data: job, error: jobError } = await supabase
      .from('crm_scrape_jobs')
      .select('*, crm_scrape_platforms(*)')
      .eq('id', job_id)
      .single();

    if (jobError || !job) {
      throw new Error(`Job not found: ${jobError?.message}`);
    }

    const platformData = job.crm_scrape_platforms || platform;
    const results: any[] = [];
    let newLeads = 0;
    let duplicatesSkipped = 0;

    // Platform-specific scraping logic
    // NOTE: This is a framework — actual scraping implementations depend on
    // API access and specific platform SDKs. The structure supports:
    // 1. App Store / Google Play — use their search APIs
    // 2. Social Media — use platform APIs (Meta Graph, Twitter API, etc.)
    // 3. Startup Directories — scrape public listings
    // 4. Websites — generic URL scraping

    try {
      switch (platformData?.platform_type) {
        case 'app_store': {
          // For App Store / Google Play, use their search APIs
          // Example: Search for apps matching the query
          const searchUrl = platformData.name.includes('Google')
            ? `https://play.google.com/store/search?q=${encodeURIComponent(job.search_query)}&c=apps`
            : `https://itunes.apple.com/search?term=${encodeURIComponent(job.search_query)}&entity=software&limit=25`;

          if (platformData.name.includes('Apple')) {
            // Apple iTunes Search API (public, no auth required)
            const response = await fetch(searchUrl);
            if (response.ok) {
              const data = await response.json();
              const appResults = data.results || [];

              for (const app of appResults) {
                results.push({
                  company_name: app.artistName || app.trackName,
                  contact_name: null,
                  email: null,
                  phone: null,
                  type: job.type_filter || 'sp',
                  category: job.category_filter || app.primaryGenreName,
                  country: job.country_filter || null,
                  source_platform: 'Apple App Store',
                  source_url: app.trackViewUrl,
                  social_links: { website: app.sellerUrl || null },
                });
              }
            }
          }
          break;
        }

        case 'startup_dir': {
          // For Product Hunt, Y Combinator, Wellfound — these require API access
          // Placeholder: In production, integrate with their APIs
          // Product Hunt: https://api.producthunt.com/v2/api/graphql
          // YC: Public directory can be scraped
          // Wellfound: GraphQL API
          console.log(`Startup directory scraping for: ${platformData.name}`);
          break;
        }

        case 'social': {
          // Social media platforms require OAuth and specific API access
          // Facebook: Graph API
          // LinkedIn: Marketing API
          // Twitter/X: API v2
          // These need to be configured in crm_integrations
          console.log(`Social media scraping for: ${platformData.name}`);
          break;
        }

        case 'website': {
          // Generic website scraping
          // In production, use a headless browser or scraping service
          console.log(`Website scraping for: ${platformData.base_url}`);
          break;
        }
      }
    } catch (scrapeError) {
      console.error('Scraping error:', scrapeError);
    }

    // Process results — deduplicate and insert
    for (const lead of results) {
      // Generate dedup hash
      const raw = `${(lead.company_name || '').toLowerCase().trim()}|${(lead.email || '').toLowerCase().trim()}|${(lead.phone || '').trim()}`;
      const encoder = new TextEncoder();
      const data = encoder.encode(raw);
      const hashBuffer = await crypto.subtle.digest('SHA-256', data);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const dedupHash = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');

      // Check for existing
      const { data: existing } = await supabase
        .from('crm_leads')
        .select('id')
        .eq('dedup_hash', dedupHash)
        .limit(1);

      if (existing && existing.length > 0) {
        duplicatesSkipped++;
        continue;
      }

      // Insert new lead
      const { error: insertError } = await supabase.from('crm_leads').insert({
        company_name: lead.company_name,
        contact_name: lead.contact_name,
        email: lead.email,
        phone: lead.phone,
        type: lead.type,
        target_role: lead.type,
        category: lead.category,
        country: lead.country,
        source_platform: lead.source_platform,
        source_url: lead.source_url,
        social_links: lead.social_links || {},
        status: 'not_contacted',
        dedup_hash: dedupHash,
        scraped_at: new Date().toISOString(),
        assigned_admin_id: job.admin_id,
      });

      if (!insertError) {
        newLeads++;
      } else if (insertError.code === '23505') {
        // Unique constraint violation (duplicate)
        duplicatesSkipped++;
      } else {
        console.error('Insert error:', insertError);
      }
    }

    // Update job as completed
    await supabase.from('crm_scrape_jobs').update({
      status: 'completed',
      completed_at: new Date().toISOString(),
      results_count: results.length,
      new_leads_count: newLeads,
      duplicates_skipped: duplicatesSkipped,
    }).eq('id', job_id);

    return new Response(JSON.stringify({
      success: true,
      results_count: results.length,
      new_leads: newLeads,
      duplicates_skipped: duplicatesSkipped,
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('Error:', error);

    // Try to update job as failed
    try {
      const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
      const supabaseKey = adminKey();
      const supabase = createClient(supabaseUrl, supabaseKey);
      const { job_id } = await req.clone().json().catch(() => ({ job_id: null }));
      if (job_id) {
        await supabase.from('crm_scrape_jobs').update({
          status: 'failed',
          error_log: error.message,
          completed_at: new Date().toISOString(),
        }).eq('id', job_id);
      }
    } catch {}

    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
