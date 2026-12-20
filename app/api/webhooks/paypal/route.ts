import { NextRequest, NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/server';
import { getOrder, verifyWebhookSignature } from '@/lib/paypal';
import {
  extractCompletedPayPalCapture,
  isPaymentEvidenceForOrder,
} from '@/lib/payments/verification';

export const runtime = 'nodejs';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function POST(request: NextRequest) {
  const contentLength = Number(request.headers.get('content-length') ?? 0);
  if (contentLength > 256_000) {
    return NextResponse.json({ error: 'Webhook payload too large' }, { status: 413 });
  }

  const body = await request.text();
  if (body.length > 256_000) {
    return NextResponse.json({ error: 'Webhook payload too large' }, { status: 413 });
  }

  let event: unknown;
  try {
    event = JSON.parse(body) as unknown;
  } catch {
    return NextResponse.json({ error: 'Invalid webhook payload' }, { status: 400 });
  }
  if (!isRecord(event) || typeof event.id !== 'string' || typeof event.event_type !== 'string') {
    return NextResponse.json({ error: 'Invalid webhook payload' }, { status: 400 });
  }

  const webhookId = process.env.PAYPAL_WEBHOOK_ID;
  if (!webhookId) {
    console.error('PayPal webhook is not configured with a webhook ID.');
    return NextResponse.json({ error: 'Webhook verification is not configured' }, { status: 503 });
  }

  const signatureHeaders = {
    'paypal-auth-algo': request.headers.get('paypal-auth-algo') ?? '',
    'paypal-cert-url': request.headers.get('paypal-cert-url') ?? '',
    'paypal-transmission-id': request.headers.get('paypal-transmission-id') ?? '',
    'paypal-transmission-sig': request.headers.get('paypal-transmission-sig') ?? '',
    'paypal-transmission-time': request.headers.get('paypal-transmission-time') ?? '',
  };
  let isVerified = false;
  try {
    isVerified = await verifyWebhookSignature(body, signatureHeaders, webhookId);
  } catch (error: unknown) {
    console.error('PayPal webhook verification unavailable:', error);
    return NextResponse.json({ error: 'Webhook verification unavailable' }, { status: 503 });
  }
  if (!isVerified) {
    return NextResponse.json({ error: 'Invalid webhook signature' }, { status: 401 });
  }

  if (event.event_type !== 'PAYMENT.CAPTURE.COMPLETED') {
    return NextResponse.json({ received: true });
  }

  const resource = event.resource;
  if (
    !isRecord(resource) ||
    resource.status !== 'COMPLETED' ||
    typeof resource.id !== 'string' ||
    !isRecord(resource.supplementary_data) ||
    !isRecord(resource.supplementary_data.related_ids) ||
    typeof resource.supplementary_data.related_ids.order_id !== 'string'
  ) {
    return NextResponse.json({ error: 'Invalid completed-capture event' }, { status: 400 });
  }

  const paypalOrderId = resource.supplementary_data.related_ids.order_id;
  let paypalOrder;
  try {
    paypalOrder = await getOrder(paypalOrderId);
  } catch (error: unknown) {
    console.error('PayPal order verification failed:', error);
    return NextResponse.json({ error: 'Unable to verify PayPal order' }, { status: 503 });
  }
  const capture = extractCompletedPayPalCapture(paypalOrder);
  const eventAmount = isRecord(resource.amount) ? resource.amount.value : null;
  const eventCurrency = isRecord(resource.amount) ? resource.amount.currency_code : null;
  const parsedEventAmount =
    typeof eventAmount === 'string' && /^\d+(?:\.\d{1,2})?$/.test(eventAmount)
      ? Number(eventAmount)
      : Number.NaN;

  if (
    !capture ||
    capture.paypalOrderId !== paypalOrderId ||
    capture.captureId !== resource.id ||
    !/^[0-9a-f-]{36}$/i.test(capture.referenceId) ||
    !isPaymentEvidenceForOrder({
      orderId: capture.referenceId,
      expectedProviderOrderId: paypalOrderId,
      expectedAmount: capture.amount,
      expectedCurrency: capture.currency,
      providerOrderId: capture.paypalOrderId,
      referenceId: capture.referenceId,
      amount: parsedEventAmount,
      currency: typeof eventCurrency === 'string' ? eventCurrency : '',
    })
  ) {
    return NextResponse.json({ error: 'PayPal capture details do not match' }, { status: 400 });
  }

  const serviceClient = await createServiceClient();
  const { error } = await serviceClient.rpc('finalize_online_payment', {
    p_provider: 'paypal',
    p_event_id: event.id,
    p_event_type: event.event_type,
    p_order_id: capture.referenceId,
    p_provider_order_id: paypalOrderId,
    p_amount: capture.amount,
    p_currency: capture.currency,
  });
  if (error) {
    console.error('PayPal payment finalization failed:', error.code);
    return NextResponse.json({ error: 'Unable to finalize payment' }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
