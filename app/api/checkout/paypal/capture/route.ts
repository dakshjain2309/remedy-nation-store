import { NextRequest, NextResponse } from 'next/server';
import { createClient, createServiceClient } from '@/lib/supabase/server';
import { captureOrder, getOrder } from '@/lib/paypal';
import {
  canAccessPaymentOrder,
  extractCompletedPayPalCapture,
  isPaymentEvidenceForOrder,
} from '@/lib/payments/verification';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function POST(request: NextRequest) {
  try {
    const body: unknown = await request.json();
    const orderId = isRecord(body) ? body.orderId : null;
    const paypalOrderId = isRecord(body) ? body.paypalOrderId : null;
    if (
      typeof orderId !== 'string' ||
      !/^[0-9a-f-]{36}$/i.test(orderId) ||
      typeof paypalOrderId !== 'string' ||
      !/^[A-Za-z0-9-]{1,36}$/.test(paypalOrderId)
    ) {
      return NextResponse.json({ error: 'Invalid order details' }, { status: 400 });
    }

    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: 'Sign in to complete payment' }, { status: 401 });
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
    if (!canAccessPaymentOrder(order, user.id, 'paypal') ||
        order.paypal_order_id !== paypalOrderId) {
      return NextResponse.json({ error: 'Payment does not match this order' }, { status: 409 });
    }
    if (order.payment_status === 'paid') {
      return NextResponse.json({ success: true });
    }
    if (order.payment_status !== 'pending') {
      return NextResponse.json({ error: 'Order cannot be paid' }, { status: 409 });
    }

    let paypalOrder;
    try {
      paypalOrder = await captureOrder(paypalOrderId);
    } catch {
      // PayPal can reject a repeated capture request after an earlier request completed.
      paypalOrder = await getOrder(paypalOrderId);
    }
    const capture = extractCompletedPayPalCapture(paypalOrder);
    if (
      !capture ||
      !isPaymentEvidenceForOrder({
        orderId: order.id,
        expectedProviderOrderId: order.paypal_order_id,
        expectedAmount: Number(order.total),
        expectedCurrency: 'EUR',
        providerOrderId: capture.paypalOrderId,
        referenceId: capture.referenceId,
        amount: capture.amount,
        currency: capture.currency,
      })
    ) {
      return NextResponse.json({ error: 'PayPal payment could not be verified' }, { status: 409 });
    }

    const serviceClient = await createServiceClient();
    const { error: finalizeError } = await serviceClient.rpc('finalize_online_payment', {
      p_provider: 'paypal',
      p_event_id: `capture:${capture.captureId}`,
      p_event_type: 'CAPTURE_API',
      p_order_id: order.id,
      p_provider_order_id: capture.paypalOrderId,
      p_amount: capture.amount,
      p_currency: capture.currency,
    });
    if (finalizeError) {
      console.error('PayPal payment finalization failed:', finalizeError.code);
      return NextResponse.json({ error: 'Unable to finalize payment' }, { status: 409 });
    }

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    console.error('PayPal capture failed:', error);
    return NextResponse.json({ error: 'Unable to complete PayPal payment' }, { status: 500 });
  }
}
