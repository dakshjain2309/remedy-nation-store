import { createHash, timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { createClient as createServerClient } from '@/lib/supabase/server';
import { canAccessOrder } from '@/lib/checkout/policy';
import { getRazorpayRuntimeConfig } from '@/lib/payments/razorpay-config';
import { isAllowedSupabaseUrl } from '@/lib/supabase/url';
import { UUID_PATTERN } from '@/lib/checkout/policy';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ id: string }> };

function isGuestTokenValid(token: string | undefined, storedHash: unknown): boolean {
  if (!token || !/^[a-f0-9]{64}$/i.test(token) ||
      typeof storedHash !== 'string' || !/^[a-f0-9]{64}$/i.test(storedHash)) {
    return false;
  }
  const providedHash = createHash('sha256').update(token).digest();
  const expectedHash = Buffer.from(storedHash, 'hex');
  return providedHash.length === expectedHash.length && timingSafeEqual(providedHash, expectedHash);
}

export async function GET(request: NextRequest, { params }: RouteContext) {
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) {
    return NextResponse.json({ error: 'Order not found' }, { status: 404 });
  }

  const config = await getRazorpayRuntimeConfig();
  if (!isAllowedSupabaseUrl(config.supabaseUrl) || !config.serviceRoleKey ||
      config.serviceRoleKey.includes('placeholder')) {
    return NextResponse.json({ error: 'Order details are unavailable' }, { status: 503 });
  }
  const userClient = await createServerClient();
  const { data: { user } } = await userClient.auth.getUser();
  const serviceClient = createClient(config.supabaseUrl, config.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: order, error } = await serviceClient
    .from('orders')
    .select(`
      id, user_id, order_number, status, payment_status, payment_method,
      subtotal, shipping_cost, cod_fee, tax, total, created_at,
      guest_confirmation_token_hash,
      items:order_items(id, product_name, variant_name, quantity, unit_price, total_price),
      shipping_address:addresses!orders_shipping_address_id_fkey(full_name, address_line1, city, state, postal_code, country, phone)
    `)
    .eq('id', id)
    .maybeSingle();

  if (error) {
    console.error('Order confirmation lookup failed:', error.code);
    return NextResponse.json({ error: 'Order details are unavailable' }, { status: 503 });
  }
  if (!order) return NextResponse.json({ error: 'Order not found' }, { status: 404 });

  const token = request.cookies.get(`rn_order_${id}`)?.value;
  if (!canAccessOrder(
    { user_id: order.user_id },
    user?.id ?? null,
    isGuestTokenValid(token, order.guest_confirmation_token_hash)
  )) {
    return NextResponse.json({ error: 'Order not found' }, { status: 404 });
  }

  const safeOrder: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(order)) {
    if (key !== 'user_id' && key !== 'guest_confirmation_token_hash') {
      safeOrder[key] = value;
    }
  }
  return NextResponse.json(safeOrder, {
    headers: { 'Cache-Control': 'private, no-store' },
  });
}
