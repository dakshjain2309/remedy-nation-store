import { NextResponse } from 'next/server';
import { createClient as createAdminClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type OrderRow = {
  id: string;
  user_id: string | null;
  order_number: string;
  status: string;
  payment_status: string;
  payment_method: string;
  subtotal: number;
  shipping_cost: number;
  tax: number;
  total: number;
  notes: string | null;
  created_at: string;
};

type OrderItemRow = {
  id: string;
  order_id: string;
  product_id: string | null;
  product_name: string;
  variant_name: string | null;
  quantity: number;
  unit_price: number;
  total_price: number;
};

function extractGuestEmail(notes: string | null): string | null {
  if (!notes) return null;
  const match = notes.match(/^Guest (?:COD )?order; customer email:\s*([^\r\n]+)/i);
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

function escapeLikePattern(value: string) {
  return value.replace(/[\\%_]/g, '\\$&');
}

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Please sign in to view your orders.' }, { status: 401 });
    }

    const db = getServiceClient() ?? supabase;
    const orderSelect =
      'id, user_id, order_number, status, payment_status, payment_method, subtotal, shipping_cost, tax, total, notes, created_at';

    const { data: ownOrdersData, error: ownError } = await db
      .from('orders')
      .select(orderSelect)
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(200);

    if (ownError) {
      return NextResponse.json({ error: 'Unable to load your orders.' }, { status: 500 });
    }

    const orderMap = new Map<string, OrderRow>();
    for (const row of (ownOrdersData ?? []) as OrderRow[]) {
      orderMap.set(row.id, row);
    }

    // Match guest COD orders only when the signed-in account's email is verified.
    const verifiedEmail = user.email_confirmed_at ? user.email?.trim().toLowerCase() : null;
    if (verifiedEmail && getServiceClient()) {
      const pattern = `Guest COD order; customer email: ${escapeLikePattern(verifiedEmail)}`;
      const { data: guestOrdersData } = await db
        .from('orders')
        .select(orderSelect)
        .is('user_id', null)
        .ilike('notes', pattern)
        .order('created_at', { ascending: false })
        .limit(200);

      for (const row of (guestOrdersData ?? []) as OrderRow[]) {
        if (extractGuestEmail(row.notes) === verifiedEmail) {
          orderMap.set(row.id, row);
        }
      }
    }

    const orders = [...orderMap.values()].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );

    const orderIds = orders.map((order) => order.id);
    const itemsByOrder = new Map<string, OrderItemRow[]>();

    if (orderIds.length > 0) {
      const { data: itemsData } = await db
        .from('order_items')
        .select('id, order_id, product_id, product_name, variant_name, quantity, unit_price, total_price')
        .in('order_id', orderIds);

      for (const item of (itemsData ?? []) as OrderItemRow[]) {
        const list = itemsByOrder.get(item.order_id) ?? [];
        list.push(item);
        itemsByOrder.set(item.order_id, list);
      }
    }

    const payload = orders.map((order) => {
      const items = itemsByOrder.get(order.id) ?? [];
      return {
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
        item_count: items.reduce((sum, item) => sum + item.quantity, 0),
        items: items.map((item) => ({
          id: item.id,
          product_id: item.product_id,
          product_name: item.product_name,
          variant_name: item.variant_name,
          quantity: item.quantity,
          unit_price: Number(item.unit_price),
          total_price: Number(item.total_price),
        })),
      };
    });

    return NextResponse.json({ orders: payload }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch {
    return NextResponse.json({ error: 'Unable to load your orders.' }, { status: 500 });
  }
}
