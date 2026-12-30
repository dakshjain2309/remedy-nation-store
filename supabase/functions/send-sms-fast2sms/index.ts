// Supabase Edge Function: send-sms-fast2sms
// Zero external dependencies — can be pasted directly into Supabase Dashboard →
// Edge Functions → Deploy a new function → Via Editor.
//
// Required Edge Function Secrets (Project Settings → Edge Functions → Secrets):
//   SUPABASE_SEND_SMS_HOOK_SECRET   (from Authentication → Hooks → Send SMS)
//   FAST2SMS_API_KEY                (from Fast2SMS → Dev API)
//   FAST2SMS_ROUTE                  ("dlt" for DLT template or "q" for Quick SMS)
//   FAST2SMS_SENDER_ID              (required when FAST2SMS_ROUTE=dlt, 6-char DLT Header)
//   FAST2SMS_DLT_MESSAGE_ID         (required when FAST2SMS_ROUTE=dlt, Fast2SMS Message ID)
//   FAST2SMS_TEMPLATE_EXTRA_VARS    (optional, e.g. "10" if DLT template has a 2nd {#var#})
//   FAST2SMS_BRAND_NAME             (optional, defaults to "Remedy Nation")

const FAST2SMS_BULK_V2_URL = 'https://www.fast2sms.com/dev/bulkV2';
const TOLERANCE_SECONDS = 300;

function extractIndian10DigitPhone(phone: string): string | null {
  const digits = String(phone || '').replace(/\D/g, '');
  let local = digits;
  if (digits.length === 12 && digits.startsWith('91')) local = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith('0')) local = digits.slice(1);
  return /^[6-9]\d{9}$/.test(local) ? local : null;
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function timingSafeEqualString(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function verifySignature(
  rawBody: string,
  headers: Headers,
  rawSecret: string
): Promise<boolean> {
  const id = headers.get('webhook-id')?.trim() || '';
  const timestamp = headers.get('webhook-timestamp')?.trim() || '';
  const signature = headers.get('webhook-signature')?.trim() || '';
  if (!id || !timestamp || !signature || !/^\d+$/.test(timestamp)) return false;

  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - Number(timestamp)) > TOLERANCE_SECONDS) return false;

  const cleaned = rawSecret.trim().replace(/^v\d+,whsec_/, '').replace(/^whsec_/, '');
  if (!cleaned) return false;

  const key = await crypto.subtle.importKey(
    'raw',
    base64ToBytes(cleaned),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const mac = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(`${id}.${timestamp}.${rawBody}`)
  );
  const expected = btoa(String.fromCharCode(...new Uint8Array(mac)));

  for (const part of signature.split(/\s+/)) {
    const [version, sig] = part.split(',');
    if (version === 'v1' && sig && timingSafeEqualString(sig, expected)) return true;
  }
  return false;
}

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: { http_code: 405, message: 'Method not allowed' } }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const hookSecret = (Deno.env.get('SUPABASE_SEND_SMS_HOOK_SECRET') ?? '').trim();
  const apiKey = (Deno.env.get('FAST2SMS_API_KEY') ?? '').trim();
  if (!hookSecret || !apiKey) {
    return new Response(
      JSON.stringify({ error: { http_code: 503, message: 'SMS hook secrets are not configured.' } }),
      { status: 503, headers: { 'Content-Type': 'application/json' } }
    );
  }

  const rawBody = await req.text();
  const ok = await verifySignature(rawBody, req.headers, hookSecret);
  if (!ok) {
    return new Response(
      JSON.stringify({ error: { http_code: 401, message: 'Invalid webhook signature.' } }),
      { status: 401, headers: { 'Content-Type': 'application/json' } }
    );
  }

  let body: { user?: { phone?: string }; sms?: { otp?: string } };
  try {
    body = JSON.parse(rawBody);
  } catch {
    return new Response(
      JSON.stringify({ error: { http_code: 400, message: 'Invalid JSON payload.' } }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }

  const phone10 = extractIndian10DigitPhone(body.user?.phone ?? '');
  const otp = String(body.sms?.otp ?? '').trim();
  if (!phone10 || !/^\d{4,8}$/.test(otp)) {
    return new Response(
      JSON.stringify({ error: { http_code: 400, message: 'Invalid phone number or OTP.' } }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }

  const route = (Deno.env.get('FAST2SMS_ROUTE') ?? 'dlt').trim().toLowerCase() === 'q' ? 'q' : 'dlt';
  const senderId = (Deno.env.get('FAST2SMS_SENDER_ID') ?? '').trim();
  const dltMessageId = (Deno.env.get('FAST2SMS_DLT_MESSAGE_ID') ?? '').trim();
  const extraVars = (Deno.env.get('FAST2SMS_TEMPLATE_EXTRA_VARS') ?? '').trim();
  const brandName = (Deno.env.get('FAST2SMS_BRAND_NAME') ?? 'Remedy Nation').trim();

  let payload: Record<string, string>;
  if (route === 'q') {
    payload = {
      route: 'q',
      message: `Your ${brandName} OTP is ${otp}. Valid for 10 minutes. Do not share this code with anyone.`,
      numbers: phone10,
    };
  } else {
    if (!senderId || !dltMessageId) {
      return new Response(
        JSON.stringify({
          error: {
            http_code: 503,
            message: 'FAST2SMS_SENDER_ID and FAST2SMS_DLT_MESSAGE_ID are required for DLT route.',
          },
        }),
        { status: 503, headers: { 'Content-Type': 'application/json' } }
      );
    }
    payload = {
      route: 'dlt',
      sender_id: senderId,
      message: dltMessageId,
      variables_values: extraVars ? `${otp}|${extraVars}` : otp,
      numbers: phone10,
    };
  }

  const smsRes = await fetch(FAST2SMS_BULK_V2_URL, {
    method: 'POST',
    headers: {
      Authorization: apiKey, // Fast2SMS uses raw API key without "Bearer " prefix
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const smsJson = (await smsRes.json().catch(() => null)) as {
    return?: boolean;
    message?: string[] | string;
  } | null;

  if (!smsRes.ok || smsJson?.return !== true) {
    const providerMsg = Array.isArray(smsJson?.message)
      ? smsJson.message.join(' ')
      : typeof smsJson?.message === 'string'
        ? smsJson.message
        : `HTTP ${smsRes.status}`;
    return new Response(
      JSON.stringify({ error: { http_code: 502, message: `Fast2SMS failed: ${providerMsg}` } }),
      { status: 502, headers: { 'Content-Type': 'application/json' } }
    );
  }

  return new Response(JSON.stringify({}), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
});
