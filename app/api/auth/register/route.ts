import { NextRequest, NextResponse } from 'next/server';
import { createClient as createServiceClient } from '@supabase/supabase-js';
import { createClient as createServerSupabase } from '@/lib/supabase/server';
import { isEmailIdentifier, normalizePhoneToE164 } from '@/lib/auth/phone';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => null)) as {
      fullName?: unknown;
      email?: unknown;
      phone?: unknown;
      password?: unknown;
    } | null;

    const fullName = typeof body?.fullName === 'string' ? body.fullName.trim().slice(0, 120) : '';
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const rawPhone = typeof body?.phone === 'string' ? body.phone.trim() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!fullName) {
      return NextResponse.json({ error: 'Please enter your full name.' }, { status: 400 });
    }
    if (!isEmailIdentifier(email)) {
      return NextResponse.json({ error: 'Please enter a valid email address.' }, { status: 400 });
    }
    if (password.length < 6 || password.length > 256) {
      return NextResponse.json(
        { error: 'Password must be between 6 and 256 characters.' },
        { status: 400 }
      );
    }

    let normalizedPhone: string | null = null;
    if (rawPhone) {
      normalizedPhone = normalizePhoneToE164(rawPhone);
      if (!normalizedPhone) {
        return NextResponse.json(
          { error: 'Enter a valid 10-digit mobile number or leave it blank.' },
          { status: 400 }
        );
      }
    }

    const supabaseUrl = String(process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
    const anonKey = String(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();
    if (!supabaseUrl.startsWith('https://') || !anonKey || /placeholder/i.test(anonKey)) {
      return NextResponse.json(
        { error: 'Account service is not configured in this environment yet.' },
        { status: 503 }
      );
    }

    const supabase = await createServerSupabase();
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
          ...(normalizedPhone ? { phone: normalizedPhone } : {}),
        },
      },
    });

    if (error) {
      const msg = error.message || '';
      const friendly = /already registered|already exists/i.test(msg)
        ? 'An account with this email already exists. Please sign in instead.'
        : msg || 'Unable to create your account.';
      return NextResponse.json({ error: friendly }, { status: 400 });
    }

    // Best-effort sync to profiles with explicit customer role (never trusts client input).
    const serviceKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
    if (data?.user?.id && serviceKey && !/placeholder/i.test(serviceKey)) {
      const adminDb = createServiceClient(supabaseUrl, serviceKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      await adminDb.from('profiles').upsert(
        {
          id: data.user.id,
          email,
          full_name: fullName,
          ...(normalizedPhone ? { phone: normalizedPhone } : {}),
          role: 'customer',
        },
        { onConflict: 'id' }
      );
    }

    const requiresEmailConfirmation = !data?.session;
    return NextResponse.json(
      {
        ok: true,
        requiresEmailConfirmation,
        message: requiresEmailConfirmation
          ? 'Account created! Please check your email inbox to confirm your email address, then sign in.'
          : 'Account created successfully.',
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('Register route failed:', err);
    return NextResponse.json(
      { error: 'Unable to create your account right now. Please try again.' },
      { status: 500 }
    );
  }
}
