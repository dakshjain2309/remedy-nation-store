import { NextRequest, NextResponse } from 'next/server';
import { createClient as createServiceClient } from '@supabase/supabase-js';
import { createClient as createServerSupabase } from '@/lib/supabase/server';
import {
  getPhoneLookupCandidates,
  isEmailIdentifier,
  normalizePhoneToE164,
} from '@/lib/auth/phone';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => null)) as {
      identifier?: unknown;
      password?: unknown;
    } | null;

    const identifier = typeof body?.identifier === 'string' ? body.identifier.trim() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!identifier || !password || identifier.length > 200 || password.length > 256) {
      return NextResponse.json(
        { error: 'Please enter your email or mobile number and password.' },
        { status: 400 }
      );
    }

    const supabaseUrl = String(process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
    const anonKey = String(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();
    if (!supabaseUrl.startsWith('https://') || !anonKey || /placeholder/i.test(anonKey)) {
      return NextResponse.json(
        { error: 'Account service is not configured in this environment yet.' },
        { status: 503 }
      );
    }

    let resolvedEmail: string | null = null;
    if (isEmailIdentifier(identifier)) {
      resolvedEmail = identifier.toLowerCase();
    } else {
      const e164 = normalizePhoneToE164(identifier);
      if (!e164) {
        return NextResponse.json(
          { error: 'Enter a valid email address or 10-digit mobile number.' },
          { status: 400 }
        );
      }

      const serviceKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
      if (!serviceKey || /placeholder/i.test(serviceKey)) {
        return NextResponse.json(
          { error: 'Mobile number password sign-in requires server Supabase service configuration. Use email or OTP sign-in.' },
          { status: 503 }
        );
      }

      const adminDb = createServiceClient(supabaseUrl, serviceKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const candidates = getPhoneLookupCandidates(e164);

      const { data: profile } = await adminDb
        .from('profiles')
        .select('email')
        .in('phone', candidates)
        .limit(1)
        .maybeSingle();

      if (profile?.email && typeof profile.email === 'string') {
        resolvedEmail = profile.email;
      }
    }

    // Always return the same generic error on unknown accounts or wrong passwords.
    if (!resolvedEmail) {
      return NextResponse.json(
        { error: 'Invalid email/mobile number or password.' },
        { status: 401 }
      );
    }

    const supabase = await createServerSupabase();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: resolvedEmail,
      password,
    });

    if (error || !data?.user) {
      return NextResponse.json(
        { error: 'Invalid email/mobile number or password.' },
        { status: 401 }
      );
    }

    const { data: isAdmin } = await supabase.rpc('is_store_admin');

    return NextResponse.json(
      { ok: true, isAdmin: isAdmin === true },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('Login route failed:', err);
    return NextResponse.json(
      { error: 'Unable to sign in right now. Please try again.' },
      { status: 500 }
    );
  }
}
