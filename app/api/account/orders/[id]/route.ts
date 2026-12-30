import { NextResponse } from 'next/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { extractOrderShippingInfo } from '@/lib/orders/shipping-info';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function extractGuestEmail(notes: string | null): string | null {
  if (!notes) return null;
  const match = notes.match(/^Guest COD order; customer email:\s*(.+)$/im);
  return match?.[1]?.trim().toLowerCase() ?? null;
}

function getServiceClient() {
  const url = String(process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
  const secret = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url.startsWith('https://') || !secret || /placeholder/i.test(secret)) {
    return null;
  }
  return createAdminClient(url, secret, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!UUID_PATTERN.test(id)) {
      return NextResponse.json({ error: 'Invalid order ID.' }, { status: 400 });
    }

    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Please sign in to view this order.' }, { status: 401 });
    }

    const serviceClient = getServiceClient();
    const db = serviceClient ?? supabase;

    const { data: order, error: orderError } = await db
      .from('orders')
      .select(
        'id, user_id, order_number, status, payment_status, payment_method, subtotal, shipping_cost, tax, total, shipping_address_id, notes, created_at'
      )
      .eq('id', id)
      .maybeSingle();

    if (orderError || !order) {
      return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
    }

    const verifiedEmail = user.email_confirmed_at ? user.email?.trim().toLowerCase() : null;
    const isOwner = order.user_id === user.id;
    const isVerifiedGuestOrder =
      Boolean(serviceClient) &&
      order.user_id === null &&
      Boolean(verifiedEmail) &&
      extractGuestEmail(order.notes) === verifiedEmail;

    if (!isOwner && !isVerifiedGuestOrder) {
      return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
    }

    const [{ data: items }, { data: address }] = await Promise.all([
      db
        .from('order_items')
        .select('id, product_id, product_name, variant_name, quantity, unit_price, total_price')
        .eq('order_id', order.id),
      order.shipping_address_id
        ? db
            .from('addresses')
            .select('full_name, address_line1, address_line2, city, state, postal_code, country, phone')
            .eq('id', order.shipping_address_id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    return NextResponse.json(
      {
        order: {
          id: order.id,
          order_number: order.order_number,
          status: order.status,
          payment_status: order.payment_status,
          payment_method: order.payment_method,
          subtotal: Number(order.subtotal),
          shipping_cost: Number(order.shipping_cost),
          tax: Number(order.tax),
          total: Number(order.total),
          created_at: order.created_at,
          shipping_address: address ?? null,
          shipping_info: extractOrderShippingInfo(order.notes),
          items: (items ?? []).map((item: {
            id: string;
            product_id: string | null;
            product_name: string;
            variant_name: string | null;
            quantity: number;
            unit_price: number;
            total_price: number;
          }) => ({
            id: item.id,
            product_id: item.product_id,
            product_name: item.product_name,
            variant_name: item.variant_name,
            quantity: item.quantity,
            unit_price: Number(item.unit_price),
            total_price: Number(item.total_price),
          })),
        },
      },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch {
    return NextResponse.json({ error: 'Unable to load order details.' }, { status: 500 });
  }
}
