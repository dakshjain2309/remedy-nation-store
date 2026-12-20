import { NextRequest, NextResponse } from 'next/server';
import type Stripe from 'stripe';
import { createClient, createServiceClient } from '@/lib/supabase/server';
import { getStripe } from '@/lib/stripe';
import type { OrderItem } from '@/types';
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
      .select('id, user_id, payment_method, payment_status, total, shipping_cost, tax, items:order_items(*)')
      .eq('id', orderId)
      .eq('user_id', user.id)
      .maybeSingle();

    if (orderError || !order) {
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }
    if (
      !canAccessPaymentOrder(order, user.id, 'stripe') ||
      order.payment_status !== 'pending'
    ) {
      return NextResponse.json({ error: 'Order is not available for Stripe payment' }, { status: 409 });
    }
    if (!Array.isArray(order.items) || order.items.length === 0) {
      return NextResponse.json({ error: 'Order has no payable items' }, { status: 409 });
    }

    const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = order.items.map((item: OrderItem) => ({
      price_data: {
        currency: 'eur',
        product_data: {
          name: item.product_name + (item.variant_name ? ` - ${item.variant_name}` : ''),
        },
        unit_amount: Math.round(Number(item.unit_price) * 100),
      },
      quantity: item.quantity,
    }));

    if (Number(order.shipping_cost) > 0) {
      lineItems.push({
        price_data: {
          currency: 'eur',
          product_data: { name: 'Shipping' },
          unit_amount: Math.round(Number(order.shipping_cost) * 100),
        },
        quantity: 1,
      });
    }
    if (Number(order.tax) > 0) {
      lineItems.push({
        price_data: {
          currency: 'eur',
          product_data: { name: 'Tax' },
          unit_amount: Math.round(Number(order.tax) * 100),
        },
        quantity: 1,
      });
    }

    const itemTotal = lineItems.reduce(
      (total, item) => total + (item.price_data?.unit_amount ?? 0) * (item.quantity ?? 0),
      0
    );
    if (itemTotal !== Math.round(Number(order.total) * 100)) {
      return NextResponse.json({ error: 'Order total does not match its items' }, { status: 409 });
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL;
    if (!appUrl) {
      return NextResponse.json({ error: 'Checkout is not configured' }, { status: 503 });
    }
    const stripe = getStripe();
    const session = await stripe.checkout.sessions.create(
      {
        payment_method_types: ['card'],
        line_items: lineItems,
        mode: 'payment',
        success_url: `${appUrl}/checkout/success?orderId=${order.id}&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${appUrl}/checkout?orderId=${order.id}`,
        metadata: { orderId: order.id },
        payment_intent_data: { metadata: { orderId: order.id } },
      },
      { idempotencyKey: `remedy-checkout-${order.id}` }
    );

    const serviceClient = await createServiceClient();
    const { error: bindError } = await serviceClient.rpc('bind_online_payment_order', {
      p_order_id: order.id,
      p_user_id: user.id,
      p_provider: 'stripe',
      p_provider_order_id: session.id,
    });
    if (bindError) {
      console.error('Stripe checkout session binding failed:', bindError.code);
      return NextResponse.json({ error: 'Unable to start Stripe payment' }, { status: 409 });
    }
    if (!session.url) {
      return NextResponse.json({ error: 'Stripe checkout URL is unavailable' }, { status: 502 });
    }

    return NextResponse.json(
      { url: session.url },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch (error: unknown) {
    console.error(
      'Stripe checkout failed:',
      error instanceof Error ? error.message : 'Unknown checkout error'
    );
    return NextResponse.json({ error: 'Unable to start Stripe payment' }, { status: 500 });
  }
}
