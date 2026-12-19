// Shared SMS provider adapter for Supabase Edge Functions (SRS Section 7.2 API 2, FR-34, FR-37, NFR-04, NFR-11)

const TEXTBEE_SEND_URL = 'https://api.textbee.dev/api/v1/gateway/send-sms';

export interface SmsSendResult {
  messageId: string;
  provider: string;
}

function resolveProvider(): string {
  const explicit = (Deno.env.get('SMS_PROVIDER') || '').trim().toLowerCase();
  if (explicit) return explicit;
  if (Deno.env.get('TEXTBEE_API_KEY')) return 'textbee';
  return 'mock';
}

export async function sendViaSmsProvider(recipient: string, message: string): Promise<SmsSendResult> {
  const provider = resolveProvider();

  if (provider === 'mock') {
    return { provider: 'mock', messageId: `mock_${crypto.randomUUID().slice(0, 8)}` };
  }

  // 10-second timeout per FR-37 and NFR-04
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);

  try {
    if (provider === 'textbee') {
      const apiKey = Deno.env.get('TEXTBEE_API_KEY') || Deno.env.get('SMS_API_KEY') || '';
      const deviceId = Deno.env.get('TEXTBEE_DEVICE_ID') || Deno.env.get('SMS_DEVICE_ID') || '';
      if (!apiKey) {
        throw new Error('TEXTBEE_API_KEY is not configured in Edge Function secrets.');
      }

      const payload: Record<string, unknown> = {
        recipients: [recipient],
        message,
      };
      if (deviceId) payload.deviceId = deviceId;

      const res = await fetch(TEXTBEE_SEND_URL, {
        method: 'POST',
        headers: {
          'x-api-key': apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        const detail = body?.message || body?.error || `TextBee HTTP ${res.status}`;
        throw new Error(String(detail));
      }

      const batchId = body?.data?.smsBatchId || body?.smsBatchId || body?.data?._id || '';
      return { provider: 'textbee', messageId: String(batchId) };
    }

    if (provider === 'semaphore') {
      const apiKey = Deno.env.get('SMS_API_KEY') || '';
      const senderName = Deno.env.get('SMS_SENDER_NAME') || '';
      if (!apiKey) {
        throw new Error('SMS_API_KEY is not configured in Edge Function secrets.');
      }
      const params = new URLSearchParams({ apikey: apiKey, number: recipient, message });
      if (senderName) params.set('sendername', senderName);

      const res = await fetch('https://api.semaphore.co/api/v4/messages', {
        method: 'POST',
        body: params,
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`Semaphore HTTP ${res.status}`);
      const data = await res.json();
      const first = Array.isArray(data) ? data[0] : data;
      return { provider: 'semaphore', messageId: String(first?.message_id || '') };
    }

    throw new Error(`Unsupported SMS_PROVIDER: ${provider}`);
  } finally {
    clearTimeout(timer);
  }
}
