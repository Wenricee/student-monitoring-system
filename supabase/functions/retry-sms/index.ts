// Supabase Edge Function: retry-sms (FR-38: up to 3 retries at 5, 15, and 30 minutes)
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { sendViaSmsProvider } from '../_shared/smsProvider.ts';

const RETRY_MINUTES = [5, 15, 30];
const PH_MOBILE_REGEX = /^\+639[0-9]{9}$/;

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const authHeader = req.headers.get('Authorization') || '';
  const body = await req.json().catch(() => ({}));
  const targetSmsId = typeof body?.sms_id === 'string' ? body.sms_id : '';

  const admin = createClient(supabaseUrl, serviceRoleKey);

  // Verify caller authorization (teacher JWT for manual retry, or service role for cron)
  if (targetSmsId) {
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Missing Authorization header' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData?.user) {
      return new Response(JSON.stringify({ error: 'Invalid or expired session' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    const { data: profile } = await admin
      .from('profiles')
      .select('role, is_active')
      .eq('auth_user_id', userData.user.id)
      .single();
    if (!profile?.is_active || profile.role !== 'teacher') {
      return new Response(JSON.stringify({ error: 'Access denied' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
  } else if (authHeader !== `Bearer ${serviceRoleKey}`) {
    return new Response(JSON.stringify({ error: 'Unauthorized batch retry request' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  let query = admin.from('sms_notification_logs').select('*').eq('status', 'Retrying');
  if (targetSmsId) {
    query = query.eq('sms_id', targetSmsId);
  } else {
    query = query.lte('next_retry_at', new Date().toISOString()).limit(20);
  }

  const { data: pendingRows, error } = await query;
  if (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const updated = [];
  for (const row of pendingRows || []) {
    const nextAttempt = (row.attempt_count || 1) + 1;

    try {
      if (!PH_MOBILE_REGEX.test(row.recipient_no || '')) {
        throw new Error('No valid mobile number');
      }

      const providerRes = await sendViaSmsProvider(row.recipient_no, row.message_body);
      const { data: sent } = await admin
        .from('sms_notification_logs')
        .update({
          status: 'Sent',
          attempt_count: nextAttempt,
          provider_message_id: providerRes.messageId,
          error_message: null,
          next_retry_at: null,
          flagged_for_review: false,
          updated_at: new Date().toISOString(),
        })
        .eq('sms_id', row.sms_id)
        .select()
        .single();
      updated.push(sent);
    } catch (err) {
      const exhausted = nextAttempt >= 4;
      const delayIdx = Math.min(nextAttempt - 1, RETRY_MINUTES.length - 1);
      const nextRetry = exhausted ? null : new Date(Date.now() + RETRY_MINUTES[delayIdx] * 60 * 1000).toISOString();

      const { data: failedOrRetry } = await admin
        .from('sms_notification_logs')
        .update({
          status: exhausted ? 'Failed' : 'Retrying',
          attempt_count: nextAttempt,
          error_message: err instanceof Error ? err.message : 'Retry failed',
          next_retry_at: nextRetry,
          flagged_for_review: exhausted,
          updated_at: new Date().toISOString(),
        })
        .eq('sms_id', row.sms_id)
        .select()
        .single();
      updated.push(failedOrRetry);
    }
  }

  return new Response(
    JSON.stringify({
      retried: updated.length,
      status: updated[0]?.status || null,
      logs: updated,
    }),
    { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
  );
});
