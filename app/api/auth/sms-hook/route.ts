import { NextRequest, NextResponse } from 'next/server';
import {
  resolveFast2SmsConfigFromEnv,
  sendOtpViaFast2Sms,
  verifyStandardWebhookSignature,
} from '@/lib/auth/fast2sms';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type SupabaseSmsHookPayload = {
  user?: {
    id?: string;
    phone?: string;
  };
  sms?: {
    otp?: string;
  };
};

/**
 * HTTPS endpoint for Supabase Dashboard → Authentication → Hooks → Send SMS Hook.
 * Verifies the Standard Webhooks signature and dispatches the OTP through Fast2SMS.
 */
export async function POST(request: NextRequest) {
  const hookSecret = String(process.env.SUPABASE_SEND_SMS_HOOK_SECRET || '').trim();
  if (!hookSecret) {
    return NextResponse.json(
      { error: { http_code: 503, message: 'SUPABASE_SEND_SMS_HOOK_SECRET is not configured.' } },
      { status: 503 }
    );
  }

  const rawBody = await request.text();
  const verification = verifyStandardWebhookSignature(
    rawBody,
    {
      id: request.headers.get('webhook-id'),
      timestamp: request.headers.get('webhook-timestamp'),
      signature: request.headers.get('webhook-signature'),
    },
    hookSecret
  );

  if (!verification.valid) {
    return NextResponse.json(
      { error: { http_code: 401, message: verification.reason || 'Unauthorized webhook request.' } },
      { status: 401 }
    );
  }

  let payload: SupabaseSmsHookPayload;
  try {
    payload = JSON.parse(rawBody) as SupabaseSmsHookPayload;
  } catch {
    return NextResponse.json(
      { error: { http_code: 400, message: 'Invalid JSON payload.' } },
      { status: 400 }
    );
  }

  const phone = typeof payload.user?.phone === 'string' ? payload.user.phone.trim() : '';
  const otp = typeof payload.sms?.otp === 'string' ? payload.sms.otp.trim() : '';
  if (!phone || !otp) {
    return NextResponse.json(
      { error: { http_code: 400, message: 'Missing recipient phone number or OTP code.' } },
      { status: 400 }
    );
  }

  const { config, error: configError } = resolveFast2SmsConfigFromEnv();
  if (!config) {
    return NextResponse.json(
      { error: { http_code: 503, message: configError || 'Fast2SMS is not configured.' } },
      { status: 503 }
    );
  }

  const result = await sendOtpViaFast2Sms({ phone, otp, config });
  if (!result.ok) {
    return NextResponse.json(
      { error: { http_code: 502, message: result.error } },
      { status: 502 }
    );
  }

  // Supabase Auth expects HTTP 200 with an empty JSON object on success.
  return NextResponse.json({}, { status: 200 });
}
