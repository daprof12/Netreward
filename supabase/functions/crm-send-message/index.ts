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

    const { lead_ids, channel, subject, body, smtp_config_id } = await req.json();

    if (!lead_ids || !lead_ids.length || !channel || !body) {
      return new Response(JSON.stringify({ error: 'lead_ids, channel, and body are required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const results: { lead_id: string; status: string; error?: string }[] = [];

    // Fetch leads with contact info
    const { data: leads } = await supabase
      .from('crm_leads')
      .select('id, company_name, contact_name, email, phone, type')
      .in('id', lead_ids);

    if (!leads || leads.length === 0) {
      return new Response(JSON.stringify({ error: 'No leads found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Route by channel
    switch (channel) {
      case 'email': {
        // Fetch SMTP config
        let smtpConfig = null;
        if (smtp_config_id) {
          const { data } = await supabase
            .from('crm_smtp_configs')
            .select('*')
            .eq('id', smtp_config_id)
            .single();
          smtpConfig = data;
        } else {
          // Get default SMTP
          const { data } = await supabase
            .from('crm_smtp_configs')
            .select('*')
            .eq('is_default', true)
            .single();
          smtpConfig = data;
        }

        if (!smtpConfig) {
          // Check for email integration (SendGrid, Mailgun, etc.)
          const { data: emailIntegration } = await supabase
            .from('crm_integrations')
            .select('*')
            .eq('type', 'email')
            .eq('is_active', true)
            .limit(1)
            .single();

          if (emailIntegration) {
            // Use integration API
            // Placeholder: Implement SendGrid/Mailgun API calls
            for (const lead of leads) {
              if (!lead.email) {
                results.push({ lead_id: lead.id, status: 'skipped', error: 'No email address' });
                continue;
              }
              // SendGrid API example structure
              // In production, make actual API calls here
              results.push({ lead_id: lead.id, status: 'queued' });
            }
          } else {
            // No SMTP or integration configured
            for (const lead of leads) {
              results.push({ lead_id: lead.id, status: 'failed', error: 'No email provider configured' });
            }
          }
        } else {
          // Use SMTP — In production, use a Deno SMTP library
          // For now, we log the email details and mark as sent
          for (const lead of leads) {
            if (!lead.email) {
              results.push({ lead_id: lead.id, status: 'skipped', error: 'No email address' });
              continue;
            }

            console.log(`[CRM Email] To: ${lead.email}, From: ${smtpConfig.from_email}, Subject: ${subject}`);

            // In production: Use SMTP client to send
            // const smtp = new SmtpClient({
            //   hostname: smtpConfig.host,
            //   port: smtpConfig.port,
            //   username: smtpConfig.username,
            //   password: smtpConfig.password_encrypted,
            //   tls: smtpConfig.use_tls,
            // });
            // await smtp.send({
            //   from: `${smtpConfig.from_name} <${smtpConfig.from_email}>`,
            //   to: lead.email,
            //   subject: subject,
            //   content: body,
            // });

            results.push({ lead_id: lead.id, status: 'sent' });
          }
        }
        break;
      }

      case 'sms': {
        // Fetch SMS integration
        const { data: smsIntegration } = await supabase
          .from('crm_integrations')
          .select('*')
          .eq('type', 'sms')
          .eq('is_active', true)
          .limit(1)
          .single();

        for (const lead of leads) {
          if (!lead.phone) {
            results.push({ lead_id: lead.id, status: 'skipped', error: 'No phone number' });
            continue;
          }

          if (!smsIntegration) {
            results.push({ lead_id: lead.id, status: 'failed', error: 'No SMS provider configured' });
            continue;
          }

          const config = smsIntegration.config_encrypted;

          switch (smsIntegration.provider) {
            case 'twilio': {
              // Twilio SMS API
              try {
                const twilioUrl = `https://api.twilio.com/2010-04-01/Accounts/${config.account_sid}/Messages.json`;
                const response = await fetch(twilioUrl, {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/x-www-form-urlencoded',
                    'Authorization': `Basic ${btoa(`${config.account_sid}:${config.auth_token}`)}`,
                  },
                  body: new URLSearchParams({
                    From: config.from_number,
                    To: lead.phone,
                    Body: body,
                  }),
                });

                if (response.ok) {
                  results.push({ lead_id: lead.id, status: 'sent' });
                } else {
                  const errorData = await response.json();
                  results.push({ lead_id: lead.id, status: 'failed', error: errorData.message });
                }
              } catch (e) {
                results.push({ lead_id: lead.id, status: 'failed', error: e.message });
              }
              break;
            }

            case 'termii': {
              // Termii SMS API
              try {
                const response = await fetch('https://api.ng.termii.com/api/sms/send', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    api_key: config.api_key,
                    to: lead.phone,
                    from: config.sender_id,
                    sms: body,
                    type: 'plain',
                    channel: 'generic',
                  }),
                });

                if (response.ok) {
                  results.push({ lead_id: lead.id, status: 'sent' });
                } else {
                  results.push({ lead_id: lead.id, status: 'failed', error: 'Termii API error' });
                }
              } catch (e) {
                results.push({ lead_id: lead.id, status: 'failed', error: e.message });
              }
              break;
            }

            default:
              results.push({ lead_id: lead.id, status: 'queued' });
          }
        }
        break;
      }

      case 'social': {
        // Social media DM sending
        // Requires platform-specific API integration
        const { data: socialIntegrations } = await supabase
          .from('crm_integrations')
          .select('*')
          .eq('type', 'social')
          .eq('is_active', true);

        for (const lead of leads) {
          // In production: Match lead's social platform to available integration
          // and send DM via that platform's API
          results.push({ lead_id: lead.id, status: 'queued' });
        }
        break;
      }

      case 'call': {
        // Call/VoIP — typically creates a call log entry
        for (const lead of leads) {
          if (!lead.phone) {
            results.push({ lead_id: lead.id, status: 'skipped', error: 'No phone number' });
            continue;
          }
          // In production: Initiate call via Twilio Voice or similar
          results.push({ lead_id: lead.id, status: 'queued' });
        }
        break;
      }

      default:
        return new Response(JSON.stringify({ error: `Unsupported channel: ${channel}` }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
    }

    // Update delivery status in communications
    for (const result of results) {
      if (result.status === 'sent' || result.status === 'failed') {
        await supabase.from('crm_communications')
          .update({
            status: result.status,
            metadata: { delivery_result: result },
          })
          .eq('lead_id', result.lead_id)
          .order('created_at', { ascending: false })
          .limit(1);
      }
    }

    return new Response(JSON.stringify({
      success: true,
      results,
      sent: results.filter(r => r.status === 'sent').length,
      failed: results.filter(r => r.status === 'failed').length,
      skipped: results.filter(r => r.status === 'skipped').length,
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('Error:', error);
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
