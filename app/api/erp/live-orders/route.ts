import { NextResponse } from 'next/server';
import { requireStoreAdmin } from '@/lib/admin/authorization';
import {
  extractGuestEmail,
  extractPaymentOptionLabel,
  extractPaymentReference,
  type LiveOrderForErp,
} from '@/lib/erp/live-orders';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type RawOrderRow = {
  id: string;
  order_number: string;
  status: LiveOrderForErp['status'];
  payment_status: LiveOrderForErp['payment_status'];
  payment_method: string;
  subtotal: number | string;
  shipping_cost: number | string;
  tax: number | string;
  total: number | string;
  notes: string | null;
  created_at: string;
  shipping_address_id: string | null;
  user_id: string | null;
};

type RawOrderItemRow = {
  order_id: string;
  product_id: string | null;
  product_name: string;
  variant_name: string | null;
  quantity: number;
  unit_price: number | string;
  total_price: number | string;
};

type RawAddressRow = {
  id: string;
  full_name: string;
  address_line1: string;
  address_line2: string | null;
  city: string;
  state: string;
  postal_code: string;
  country: string;
  phone: string | null;
};

type RawProfileRow = {
  id: string;
  full_name: string | null;
  email: string;
  phone: string | null;
};

export async function GET() {
  let supabase: Awaited<ReturnType<typeof requireStoreAdmin>>;
  try {
    supabase = await requireStoreAdmin();
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unauthorized';
    const status = message.toLowerCase().includes('sign in') ? 401 : 403;
    return NextResponse.json({ error: message }, { status });
  }

  try {
    const { data: orderRows, error: ordersError } = await supabase
      .from('orders')
      .select(
        'id, order_number, status, payment_status, payment_method, subtotal, shipping_cost, tax, total, notes, created_at, shipping_address_id, user_id'
      )
      .is('archived_at', null)
      .order('created_at', { ascending: false })
      .limit(200);

    if (ordersError) {
      return NextResponse.json(
        { error: 'Unable to load live website orders.', configured: true, orders: [] },
        { status: 500 }
      );
    }

    const orders = (orderRows ?? []) as RawOrderRow[];
    if (orders.length === 0) {
      return NextResponse.json(
        { configured: true, orders: [] },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const orderIds = orders.map((o) => o.id);
    const addressIds = [
      ...new Set(orders.flatMap((o) => (o.shipping_address_id ? [o.shipping_address_id] : []))),
    ];
    const userIds = [...new Set(orders.flatMap((o) => (o.user_id ? [o.user_id] : [])))];

    const [itemsResult, addressesResult, profilesResult] = await Promise.all([
      supabase
        .from('order_items')
        .select('order_id, product_id, product_name, variant_name, quantity, unit_price, total_price')
        .in('order_id', orderIds),
      addressIds.length > 0
        ? supabase
            .from('addresses')
            .select(
              'id, full_name, address_line1, address_line2, city, state, postal_code, country, phone'
            )
            .in('id', addressIds)
        : Promise.resolve({ data: [], error: null }),
      userIds.length > 0
        ? supabase.from('profiles').select('id, full_name, email, phone').in('id', userIds)
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (itemsResult.error || addressesResult.error || profilesResult.error) {
      return NextResponse.json(
        { error: 'Unable to load related order details.', configured: true, orders: [] },
        { status: 500 }
      );
    }

    const itemsByOrder = new Map<string, RawOrderItemRow[]>();
    for (const row of (itemsResult.data ?? []) as RawOrderItemRow[]) {
      const list = itemsByOrder.get(row.order_id) || [];
      list.push(row);
      itemsByOrder.set(row.order_id, list);
    }

    const addressesById = new Map(
      ((addressesResult.data ?? []) as RawAddressRow[]).map((a) => [a.id, a])
    );
    const profilesById = new Map(
      ((profilesResult.data ?? []) as RawProfileRow[]).map((p) => [p.id, p])
    );

    const normalized: LiveOrderForErp[] = orders.map((order) => {
      const addr = order.shipping_address_id ? addressesById.get(order.shipping_address_id) : undefined;
      const profile = order.user_id ? profilesById.get(order.user_id) : undefined;
      const guestEmail = extractGuestEmail(order.notes);
      const formattedAddress = addr
        ? [
            addr.address_line1,
            addr.address_line2,
            [addr.city, addr.state, addr.postal_code].filter(Boolean).join(', '),
            addr.country,
          ]
            .filter(Boolean)
            .join(', ')
        : '';

      return {
        id: order.id,
        order_number: order.order_number,
        status: order.status,
        payment_status: order.payment_status,
        payment_method: order.payment_method,
        payment_option_label: extractPaymentOptionLabel(order.notes, order.payment_method),
        payment_reference: extractPaymentReference(order.notes),
        subtotal: Number(order.subtotal || 0),
        shipping_cost: Number(order.shipping_cost || 0),
        tax: Number(order.tax || 0),
        total: Number(order.total || 0),
        notes: order.notes || '',
        created_at: order.created_at,
        customer_name: addr?.full_name || profile?.full_name || 'Online Customer',
        customer_email: profile?.email || guestEmail,
        customer_phone: addr?.phone || profile?.phone || '',
        shipping_address: formattedAddress,
        city: addr?.city || '',
        state: addr?.state || '',
        postal_code: addr?.postal_code || '',
        items: (itemsByOrder.get(order.id) || []).map((item) => ({
          product_id: item.product_id,
          product_name: item.product_name,
          variant_name: item.variant_name,
          quantity: Number(item.quantity),
          unit_price: Number(item.unit_price),
          total_price: Number(item.total_price),
        })),
      };
    });

    return NextResponse.json(
      { configured: true, orders: normalized },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    console.error('Failed to load live ERP orders:', error);
    return NextResponse.json(
      { error: 'Unable to load live website orders.', configured: false, orders: [] },
      { status: 500 }
    );
  }
}
