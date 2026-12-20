import { NextRequest, NextResponse } from 'next/server';
import Razorpay from 'razorpay';
import { createClient } from '@supabase/supabase-js';
import { isAllowedSupabaseUrl } from '@/lib/supabase/url';
import { getRazorpayRuntimeConfig } from '@/lib/payments/razorpay-config';
import {
  isCapturedRazorpayPayment,
  getRazorpayPaymentState,
  verifyRazorpayPaymentSignature,
} from '@/lib/payments/razorpay';
import { toRazorpaySubunits, UUID_PATTERN } from '@/lib/checkout/policy';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function POST(request: NextRequest) {
  const config = await getRazorpayRuntimeConfig();
  if (!config.keyId || !config.keySecret || !isAllowedSupabaseUrl(config.supabaseUrl) ||
      !config.serviceRoleKey || config.serviceRoleKey.includes('placeholder')) {
    return NextResponse.json({ error: 'Payment verification is not configured' }, { status: 503 });
  }

  let body: unknown;
  try {
    const raw = await request.text();
    if (raw.length > 4_000) {
      return NextResponse.json({ error: 'Request too large' }, { status: 413 });
    }
    body = JSON.parse(raw) as unknown;
  } catch {
    return NextResponse.json({ error: 'Invalid payment response' }, { status: 400 });
  }

  if (!isRecord(body) ||
      typeof body.order_id !== 'string' || !UUID_PATTERN.test(body.order_id) ||
      typeof body.razorpay_order_id !== 'string' || !/^order_[A-Za-z0-9]+$/.test(body.razorpay_order_id) ||
      typeof body.razorpay_payment_id !== 'string' || !/^pay_[A-Za-z0-9]+$/.test(body.razorpay_payment_id) ||
      typeof body.razorpay_signature !== 'string') {
    return NextResponse.json({ error: 'Invalid payment response' }, { status: 400 });
  }

  if (!verifyRazorpayPaymentSignature(
    body.razorpay_order_id,
    body.razorpay_payment_id,
    body.razorpay_signature,
    config.keySecret
  )) {
    return NextResponse.json({ error: 'Payment signature is invalid' }, { status: 401 });
  }

  const serviceClient = createClient(config.supabaseUrl, config.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: order, error: orderError } = await serviceClient
    .from('orders')
    .select('id, payment_method, payment_status, total, razorpay_order_id')
    .eq('id', body.order_id)
    .maybeSingle();
  if (orderError || !order || order.payment_method !== 'razorpay' ||
      order.razorpay_order_id !== body.razorpay_order_id) {
    return NextResponse.json({ error: 'Payment order was not found' }, { status: 404 });
  }

  const razorpay = new Razorpay({ key_id: config.keyId, key_secret: config.keySecret });
  let payment;
  try {
    payment = await razorpay.payments.fetch(body.razorpay_payment_id);
  } catch (error) {
    console.error('Razorpay payment lookup failed:', error);
    return NextResponse.json({ error: 'Unable to verify payment status' }, { status: 503 });
  }

  const amountSubunits = toRazorpaySubunits(Number(order.total));
  if (payment.order_id !== body.razorpay_order_id ||
      payment.amount !== amountSubunits || payment.currency !== 'INR') {
    return NextResponse.json({ error: 'Payment details do not match this order' }, { status: 400 });
  }

  const paymentState = getRazorpayPaymentState(payment);
  if (paymentState === 'failed') {
    const { error } = await serviceClient.from('orders')
      .update({ payment_status: 'failed' })
      .eq('id', order.id)
      .eq('payment_method', 'razorpay')
      .eq('razorpay_order_id', body.razorpay_order_id)
      .eq('payment_status', 'pending');
    if (error) {
      console.error('Razorpay failed payment update failed:', error.code);
      return NextResponse.json({ error: 'Unable to update payment status' }, { status: 500 });
    }
    return NextResponse.json({ status: 'failed' }, { status: 200 });
  }

  if (paymentState === 'pending') {
    return NextResponse.json(
      { status: 'pending', message: 'Payment is awaiting provider confirmation.' },
      { status: 202 }
    );
  }
  if (paymentState !== 'paid') {
    return NextResponse.json({ error: 'Payment has an unsupported provider status' }, { status: 502 });
  }
  if (!isCapturedRazorpayPayment(payment, {
    orderId: body.razorpay_order_id,
    amountSubunits,
  })) {
    return NextResponse.json({ error: 'Payment details do not match this order' }, { status: 400 });
  }

  const { error: finalizeError } = await serviceClient.rpc('finalize_online_payment', {
    p_provider: 'razorpay',
    p_event_id: `checkout-verify:${body.razorpay_payment_id}`,
    p_event_type: 'checkout.payment.verified',
    p_order_id: order.id,
    p_provider_order_id: body.razorpay_order_id,
    p_amount: payment.amount / 100,
    p_currency: payment.currency,
  });
  if (finalizeError) {
    console.error('Razorpay payment finalization failed:', finalizeError.code);
    return NextResponse.json({ error: 'Unable to finalize payment' }, { status: 500 });
  }

  const { error: referenceError } = await serviceClient.from('orders')
    .update({ razorpay_payment_id: body.razorpay_payment_id })
    .eq('id', order.id)
    .eq('payment_method', 'razorpay')
    .eq('razorpay_order_id', body.razorpay_order_id)
    .eq('payment_status', 'paid');
  if (referenceError) {
    console.error('Razorpay payment reference update failed:', referenceError.code);
    return NextResponse.json({ error: 'Payment succeeded but order details are updating' }, { status: 503 });
  }

  return NextResponse.json({ status: 'paid' }, { headers: { 'Cache-Control': 'no-store' } });
}
