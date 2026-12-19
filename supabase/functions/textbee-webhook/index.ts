// Supabase Edge Function: textbee-webhook
// Receives TextBee delivery events (MESSAGE_DELIVERED, MESSAGE_FAILED) and updates sms_notification_logs.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

async function verifyTextbeeSignature(rawBody: string, signatureHeader: string, secret: string): Promise<boolean> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBytes = await crypto.subtle.sign('HMAC', key, encoder.encode(rawBody));
  const computedHex = Array.from(new Uint8Array(sigBytes))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return computedHex === signatureHeader.toLowerCase();
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405 });
  }

  const rawBody = await req.text();
  const webhookSecret = Deno.env.get('TEXTBEE_WEBHOOK_SECRET') || '';
  if (webhookSecret) {
    const signature = req.headers.get('X-Textbee-Signature') || '';
    const valid = signature ? await verifyTextbeeSignature(rawBody, signature, webhookSecret) : false;
    if (!valid) {
      return new Response(JSON.stringify({ error: 'Invalid webhook signature' }), { status: 401 });
    }
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON payload' }), { status: 400 });
  }

  const smsBatchId = String(payload.smsBatchId || '');
  const recipient = String(payload.recipient || '');
  const eventType = String(payload.webhookEvent || '').toUpperCase();
  const rawStatus = String(payload.status || '').toLowerCase();

  if (!smsBatchId) {
    return new Response(JSON.stringify({ error: 'Missing smsBatchId' }), { status: 400 });
  }

  let nextStatus: 'Delivered' | 'Failed' | 'Sent' | null = null;
  if (eventType === 'MESSAGE_DELIVERED' || rawStatus === 'delivered') {
    nextStatus = 'Delivered';
  } else if (eventType === 'MESSAGE_FAILED' || rawStatus === 'failed') {
    nextStatus = 'Failed';
  } else if (eventType === 'MESSAGE_SENT' || rawStatus === 'sent') {
    nextStatus = 'Sent';
  }

  if (!nextStatus) {
    return new Response(JSON.stringify({ ignored: true }), { status: 200 });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const admin = createClient(supabaseUrl, serviceRoleKey);

  const updates: Record<string, unknown> = {
    status: nextStatus,
    updated_at: new Date().toISOString(),
  };

  if (nextStatus === 'Failed') {
    updates.error_message = String(payload.errorMessage || payload.errorCode || 'Carrier delivery failed');
    updates.flagged_for_review = true;
  } else if (nextStatus === 'Delivered') {
    updates.error_message = null;
    updates.flagged_for_review = false;
  }

  let query = admin.from('sms_notification_logs').update(updates).eq('provider_message_id', smsBatchId);
  if (recipient) {
    query = query.eq('recipient_no', recipient);
  }

  const { data, error } = await query.select('sms_id, status');
  if (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 });
  }

  return new Response(JSON.stringify({ updated: data?.length || 0, logs: data }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
});
