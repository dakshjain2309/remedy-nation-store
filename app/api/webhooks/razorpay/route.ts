import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { isAllowedSupabaseUrl } from '@/lib/supabase/url';
import { getRazorpayRuntimeConfig } from '@/lib/payments/razorpay-config';
import { verifyRazorpayWebhookSignature } from '@/lib/payments/razorpay';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function POST(request: NextRequest) {
  const contentLength = Number(request.headers.get('content-length') ?? 0);
  if (contentLength > 256_000) {
    return NextResponse.json({ error: 'Webhook payload too large' }, { status: 413 });
  }
  const rawBody = await request.text();
  if (rawBody.length > 256_000) {
    return NextResponse.json({ error: 'Webhook payload too large' }, { status: 413 });
  }

  const config = await getRazorpayRuntimeConfig();
  if (!config.webhookSecret || !isAllowedSupabaseUrl(config.supabaseUrl) ||
      !config.serviceRoleKey || config.serviceRoleKey.includes('placeholder')) {
    return NextResponse.json({ error: 'Webhook verification is not configured' }, { status: 503 });
  }
  const signature = request.headers.get('x-razorpay-signature') ?? '';
  if (!verifyRazorpayWebhookSignature(rawBody, signature, config.webhookSecret)) {
    return NextResponse.json({ error: 'Invalid webhook signature' }, { status: 401 });
  }

  let event: unknown;
  try {
    event = JSON.parse(rawBody) as unknown;
  } catch {
    return NextResponse.json({ error: 'Invalid webhook payload' }, { status: 400 });
  }
  const eventId = request.headers.get('x-razorpay-event-id');
  if (!isRecord(event) || typeof event.event !== 'string' ||
      typeof eventId !== 'string' || !/^[\x21-\x7e]{1,255}$/.test(eventId)) {
    return NextResponse.json({ error: 'Invalid webhook event' }, { status: 400 });
  }

  if (event.event !== 'payment.captured' && event.event !== 'payment.failed') {
    return NextResponse.json({ received: true });
  }

  const payload = event.payload;
  const paymentContainer = isRecord(payload) ? payload.payment : null;
  const payment = isRecord(paymentContainer) ? paymentContainer.entity : null;
  if (!isRecord(payment) ||
      typeof payment.id !== 'string' || !/^pay_[A-Za-z0-9]+$/.test(payment.id) ||
      typeof payment.order_id !== 'string' || !/^order_[A-Za-z0-9]+$/.test(payment.order_id) ||
      !Number.isSafeInteger(payment.amount) || payment.currency !== 'INR') {
    return NextResponse.json({ error: 'Invalid Razorpay payment event' }, { status: 400 });
  }

  if (event.event === 'payment.captured' &&
      (payment.status !== 'captured' || payment.captured !== true)) {
    return NextResponse.json({ error: 'Payment is not captured' }, { status: 400 });
  }
  if (event.event === 'payment.failed' && payment.status !== 'failed') {
    return NextResponse.json({ error: 'Payment is not failed' }, { status: 400 });
  }

  const serviceClient = createClient(config.supabaseUrl, config.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: order, error: orderError } = await serviceClient
    .from('orders')
    .select('id, total, payment_method, payment_status, razorpay_order_id')
    .eq('razorpay_order_id', payment.order_id)
    .maybeSingle();
  if (orderError || !order || order.payment_method !== 'razorpay') {
    return NextResponse.json({ error: 'Order not found' }, { status: 404 });
  }
  if (Math.round(Number(order.total) * 100) !== payment.amount) {
    return NextResponse.json({ error: 'Payment amount does not match the order' }, { status: 400 });
  }

  if (event.event === 'payment.failed') {
    const { error } = await serviceClient.from('orders')
      .update({ payment_status: 'failed' })
      .eq('id', order.id)
      .eq('payment_method', 'razorpay')
      .eq('payment_status', 'pending');
    if (error) {
      console.error('Razorpay failed webhook update failed:', error.code);
      return NextResponse.json({ error: 'Unable to record payment failure' }, { status: 500 });
    }
    return NextResponse.json({ received: true });
  }

  const { error: finalizeError } = await serviceClient.rpc('finalize_online_payment', {
    p_provider: 'razorpay',
    p_event_id: eventId,
    p_event_type: event.event,
    p_order_id: order.id,
    p_provider_order_id: payment.order_id,
    p_amount: payment.amount / 100,
    p_currency: payment.currency,
  });
  if (finalizeError) {
    console.error('Razorpay webhook finalization failed:', finalizeError.code);
    return NextResponse.json({ error: 'Unable to finalize payment' }, { status: 500 });
  }
  const { error: referenceError } = await serviceClient.from('orders')
    .update({ razorpay_payment_id: payment.id })
    .eq('id', order.id)
    .eq('payment_status', 'paid');
  if (referenceError) {
    console.error('Razorpay webhook reference update failed:', referenceError.code);
    return NextResponse.json({ error: 'Unable to save payment reference' }, { status: 500 });
  }
  return NextResponse.json({ received: true });
}
