import { NextRequest, NextResponse } from 'next/server';
import { createClient, createServiceClient } from '@/lib/supabase/server';
import { createOrder } from '@/lib/paypal';
import { canAccessPaymentOrder } from '@/lib/payments/verification';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function POST(request: NextRequest) {
  try {
    const body: unknown = await request.json();
    const orderId = isRecord(body) ? body.orderId : null;
    if (typeof orderId !== 'string' || !/^[0-9a-f-]{36}$/i.test(orderId)) {
      return NextResponse.json({ error: 'Order ID required' }, { status: 400 });
    }

    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: 'Sign in to continue payment' }, { status: 401 });
    }

    const { data: order, error: orderError } = await supabase
      .from('orders')
      .select('id, user_id, payment_method, payment_status, total, paypal_order_id')
      .eq('id', orderId)
      .eq('user_id', user.id)
      .maybeSingle();

    if (orderError || !order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }
    if (
      !canAccessPaymentOrder(order, user.id, 'paypal') ||
      order.payment_status !== 'pending'
    ) {
      return NextResponse.json({ error: 'Order is not available for PayPal payment' }, { status: 409 });
    }

    let paypalOrderId = order.paypal_order_id;
    if (!paypalOrderId) {
      const paypalOrder = await createOrder(Number(order.total), 'EUR', order.id);
      paypalOrderId = paypalOrder.id;

      const serviceClient = await createServiceClient();
      const { error: bindError } = await serviceClient.rpc('bind_online_payment_order', {
        p_order_id: order.id,
        p_user_id: user.id,
        p_provider: 'paypal',
        p_provider_order_id: paypalOrderId,
      });
      if (bindError) {
        console.error('PayPal order binding failed:', bindError.code);
        return NextResponse.json({ error: 'Unable to start PayPal payment' }, { status: 409 });
      }
    }

    return NextResponse.json(
      { paypalOrderId },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch (error: unknown) {
    console.error('PayPal create order failed:', error);
    return NextResponse.json({ error: 'Unable to start PayPal payment' }, { status: 500 });
  }
}
