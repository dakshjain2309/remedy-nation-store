import { NextRequest, NextResponse } from 'next/server';
import { createClient as createServiceClient } from '@supabase/supabase-js';
import { createClient as createServerSupabase } from '@/lib/supabase/server';
import { isEmailIdentifier, normalizePhoneToE164 } from '@/lib/auth/phone';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => null)) as {
      action?: unknown;
      identifier?: unknown;
      token?: unknown;
      mode?: unknown;
      fullName?: unknown;
      email?: unknown;
      password?: unknown;
    } | null;

    const action = typeof body?.action === 'string' ? body.action : '';
    const identifier = typeof body?.identifier === 'string' ? body.identifier.trim() : '';
    const mode = body?.mode === 'register' ? 'register' : 'login';

    const supabaseUrl = String(process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
    const anonKey = String(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();
    if (!supabaseUrl.startsWith('https://') || !anonKey || /placeholder/i.test(anonKey)) {
      return NextResponse.json(
        { error: 'OTP service requires Supabase Phone/Email Auth to be configured.' },
        { status: 503 }
      );
    }

    const supabase = await createServerSupabase();

    if (action === 'send') {
      if (isEmailIdentifier(identifier)) {
        const { error } = await supabase.auth.signInWithOtp({
          email: identifier.toLowerCase(),
          options: { shouldCreateUser: mode === 'register' },
        });
        if (error) {
          return NextResponse.json({ error: error.message }, { status: 400 });
        }
        return NextResponse.json({
          ok: true,
          channel: 'email',
          message: 'A 6-digit OTP code has been sent to your email address.',
        });
      }

      const e164 = normalizePhoneToE164(identifier);
      if (!e164) {
        return NextResponse.json(
          { error: 'Enter a valid 10-digit mobile number or email address.' },
          { status: 400 }
        );
      }

      const { error } = await supabase.auth.signInWithOtp({
        phone: e164,
        options: { shouldCreateUser: mode === 'register' },
      });
      if (error) {
        const msg = error.message || '';
        let friendly = msg;
        if (/signups not allowed/i.test(msg)) {
          friendly = 'No account is registered with this mobile number. Please create an account first.';
        } else if (/rate limit|too many|429/i.test(msg)) {
          friendly = 'Too many OTP requests. Please wait a minute before trying again.';
        } else if (/hook|send_sms|fast2sms|failed to send sms|status code/i.test(msg)) {
          friendly =
            'Fast2SMS could not deliver the OTP. Check your Fast2SMS API key, route (dlt or q), sender/template ID, and wallet balance.';
        } else if (/phone|sms|provider|unsupported|disabled/i.test(msg)) {
          friendly =
            'SMS OTP is currently disabled. Please sign in using your Email & Password or Email OTP instead.';
        }
        return NextResponse.json({ error: friendly }, { status: 400 });
      }
      return NextResponse.json({
        ok: true,
        channel: 'sms',
        phone: e164,
        message: `OTP sent to ${e164}.`,
      });
    }

    if (action === 'verify') {
      const token = typeof body?.token === 'string' ? body.token.trim().replace(/\D/g, '') : '';
      if (token.length < 4 || token.length > 8) {
        return NextResponse.json({ error: 'Enter the numeric OTP code you received.' }, { status: 400 });
      }

      if (isEmailIdentifier(identifier)) {
        const { data, error } = await supabase.auth.verifyOtp({
          email: identifier.toLowerCase(),
          token,
          type: 'email',
        });
        if (error || !data?.user) {
          return NextResponse.json(
            { error: error?.message || 'Invalid or expired OTP code.' },
            { status: 401 }
          );
        }
        const { data: isAdmin } = await supabase.rpc('is_store_admin');
        return NextResponse.json({ ok: true, isAdmin: isAdmin === true });
      }

      const e164 = normalizePhoneToE164(identifier);
      if (!e164) {
        return NextResponse.json({ error: 'Enter a valid mobile number.' }, { status: 400 });
      }

      const { data, error } = await supabase.auth.verifyOtp({
        phone: e164,
        token,
        type: 'sms',
      });
      if (error || !data?.user) {
        return NextResponse.json(
          { error: error?.message || 'Invalid or expired OTP code.' },
          { status: 401 }
        );
      }

      // If completing registration after mobile OTP verification, attach email, password & profile.
      if (mode === 'register') {
        const fullName = typeof body?.fullName === 'string' ? body.fullName.trim().slice(0, 120) : '';
        const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
        const password = typeof body?.password === 'string' ? body.password : '';

        if (!fullName || !isEmailIdentifier(email) || password.length < 6) {
          return NextResponse.json(
            { error: 'Full name, valid email, and a password (6+ characters) are required.' },
            { status: 400 }
          );
        }

        const { error: updateError } = await supabase.auth.updateUser({
          email,
          password,
          data: { full_name: fullName, phone: e164 },
        });
        if (updateError) {
          return NextResponse.json({ error: updateError.message }, { status: 400 });
        }

        // Sync profiles row with verified phone so future phone+password logins work seamlessly.
        const serviceKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
        if (serviceKey && !/placeholder/i.test(serviceKey)) {
          const adminDb = createServiceClient(supabaseUrl, serviceKey, {
            auth: { persistSession: false, autoRefreshToken: false },
          });
          await adminDb.from('profiles').upsert(
            {
              id: data.user.id,
              email,
              full_name: fullName,
              phone: e164,
              role: 'customer',
            },
            { onConflict: 'id' }
          );
        }

        return NextResponse.json({ ok: true, isAdmin: false, registered: true });
      }

      const { data: isAdmin } = await supabase.rpc('is_store_admin');
      return NextResponse.json({ ok: true, isAdmin: isAdmin === true });
    }

    return NextResponse.json({ error: 'Unsupported OTP action.' }, { status: 400 });
  } catch (err) {
    console.error('OTP route failed:', err);
    return NextResponse.json(
      { error: 'Unable to process OTP request right now.' },
      { status: 500 }
    );
  }
}
