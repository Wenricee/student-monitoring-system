// Supabase Edge Function: send-sms (SRS Section 7.2 API 2, FR-31 to FR-40, NFR-04, NFR-11)
// Calls TextBee (or configured SMS provider) using server-side Edge Function secrets.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { sendViaSmsProvider } from '../_shared/smsProvider.ts';

const RETRY_MINUTES = [5, 15, 30];
const PH_MOBILE_REGEX = /^\+639[0-9]{9}$/;

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function buildSmsMessage(schoolName: string, studentName: string, subject: string, date: string, status: string) {
  return `[${schoolName}] Attendance Alert: ${studentName} was marked ${status.toUpperCase()} in ${subject} on ${date}.`;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Missing Authorization header' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    // Verify caller JWT and teacher role (NFR-09)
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

    const admin = createClient(supabaseUrl, serviceRoleKey);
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

    const { attendance_ids } = await req.json();
    if (!Array.isArray(attendance_ids) || attendance_ids.length === 0) {
      return new Response(JSON.stringify({ error: 'attendance_ids array is required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: settings } = await admin.from('attendance_settings').select('school_name').limit(1).single();
    const schoolName = settings?.school_name || 'Polytechnic University of the Philippines - Biñan Campus';

    const results = [];
    for (const attendanceId of attendance_ids) {
      const { data: rec } = await admin
        .from('attendance_records')
        .select('attendance_id, attendance_date, status, student_id, classes(subject), students(first_name, last_name)')
        .eq('attendance_id', attendanceId)
        .single();

      if (!rec || (rec.status !== 'Absent' && rec.status !== 'Late')) continue;

      // Skip if an SMS already exists for this attendance record and status (FR-40)
      const { data: existing } = await admin
        .from('sms_notification_logs')
        .select('sms_id')
        .eq('attendance_id', rec.attendance_id)
        .eq('trigger_status', rec.status)
        .maybeSingle();
      if (existing) continue;

      const { data: link } = await admin
        .from('parent_student_links')
        .select('guardian_id, guardians(mobile_no)')
        .eq('student_id', rec.student_id)
        .order('is_primary_contact', { ascending: false })
        .limit(1)
        .maybeSingle();

      const guardianId = link?.guardian_id || null;
      const mobile = (link?.guardians as { mobile_no?: string } | null)?.mobile_no || '';
      const studentName = `${(rec.students as { first_name: string; last_name: string }).first_name} ${(rec.students as { first_name: string; last_name: string }).last_name}`;
      const subject = (rec.classes as { subject: string }).subject;
      const messageBody = buildSmsMessage(schoolName, studentName, subject, rec.attendance_date, rec.status);

      if (!PH_MOBILE_REGEX.test(mobile)) {
        const { data: logRow } = await admin
          .from('sms_notification_logs')
          .insert({
            attendance_id: rec.attendance_id,
            guardian_id: guardianId,
            trigger_status: rec.status,
            recipient_no: mobile,
            message_body: messageBody,
            status: 'Failed',
            error_message: 'No valid mobile number',
            attempt_count: 1,
            flagged_for_review: true,
          })
          .select()
          .single();
        results.push(logRow);
        continue;
      }

      const { data: logRow } = await admin
        .from('sms_notification_logs')
        .insert({
          attendance_id: rec.attendance_id,
          guardian_id: guardianId,
          trigger_status: rec.status,
          recipient_no: mobile,
          message_body: messageBody,
          status: 'Pending',
          attempt_count: 1,
        })
        .select()
        .single();

      try {
        const providerRes = await sendViaSmsProvider(mobile, messageBody);
        const { data: sentRow } = await admin
          .from('sms_notification_logs')
          .update({
            status: 'Sent',
            provider_message_id: providerRes.messageId,
            updated_at: new Date().toISOString(),
          })
          .eq('sms_id', logRow.sms_id)
          .select()
          .single();
        results.push(sentRow);
      } catch (sendErr) {
        const nextRetry = new Date(Date.now() + RETRY_MINUTES[0] * 60 * 1000).toISOString();
        const { data: retryRow } = await admin
          .from('sms_notification_logs')
          .update({
            status: 'Retrying',
            error_message: sendErr instanceof Error ? sendErr.message : 'SMS request failed',
            next_retry_at: nextRetry,
            updated_at: new Date().toISOString(),
          })
          .eq('sms_id', logRow.sms_id)
          .select()
          .single();
        results.push(retryRow);
      }
    }

    return new Response(JSON.stringify({ processed: results.length, logs: results }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err instanceof Error ? err.message : 'Unexpected server error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
