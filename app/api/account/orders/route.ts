import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { createClient as createServerClient } from '@/lib/supabase/server';
import { getRazorpayRuntimeConfig } from '@/lib/payments/razorpay-config';
import { isAllowedSupabaseUrl } from '@/lib/supabase/url';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  const userClient = await createServerClient();
  const { data: { user }, error: authError } = await userClient.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ error: 'Sign in to view your orders' }, { status: 401 });
  }

  const config = await getRazorpayRuntimeConfig();
  if (!isAllowedSupabaseUrl(config.supabaseUrl) || !config.serviceRoleKey ||
      config.serviceRoleKey.includes('placeholder')) {
    return NextResponse.json({ error: 'Order history is unavailable' }, { status: 503 });
  }
  const serviceClient = createClient(config.supabaseUrl, config.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await serviceClient
    .from('orders')
    .select(`
      id, order_number, status, payment_status, payment_method,
      total, created_at, items:order_items(quantity)
    `)
    .eq('user_id', user.id)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Account order history lookup failed:', error.code);
    return NextResponse.json({ error: 'Order history is unavailable' }, { status: 503 });
  }
  return NextResponse.json({ orders: data || [] }, {
    headers: { 'Cache-Control': 'private, no-store' },
  });
}
