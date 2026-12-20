import { createHmac, timingSafeEqual } from 'node:crypto';

export function buildRazorpayOrderRequest(
  order: { id: string; orderNumber: string; amountSubunits: number }
) {
  return {
    amount: order.amountSubunits,
    currency: 'INR' as const,
    receipt: order.orderNumber,
    notes: { internal_order_id: order.id },
  };
}

function constantTimeHexMatch(expected: string, provided: string): boolean {
  if (!/^[a-f0-9]+$/i.test(provided) || provided.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(provided, 'hex'));
}

export function verifyRazorpayPaymentSignature(
  orderId: string,
  paymentId: string,
  signature: string,
  secret: string
): boolean {
  if (!orderId || !paymentId || !signature || !secret) return false;
  const expected = createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  return constantTimeHexMatch(expected, signature);
}

export function verifyRazorpayWebhookSignature(
  rawBody: string,
  signature: string,
  secret: string
): boolean {
  if (!signature || !secret) return false;
  const expected = createHmac('sha256', secret).update(rawBody).digest('hex');
  return constantTimeHexMatch(expected, signature);
}

export function isCapturedRazorpayPayment(
  value: unknown,
  expected: { orderId: string; amountSubunits: number }
): boolean {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const payment = value as Record<string, unknown>;
  return payment.status === 'captured' &&
    payment.captured === true &&
    payment.order_id === expected.orderId &&
    payment.currency === 'INR' &&
    payment.amount === expected.amountSubunits;
}

export function getRazorpayPaymentState(value: unknown): 'paid' | 'failed' | 'pending' | 'unknown' {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return 'unknown';
  const payment = value as Record<string, unknown>;
  if (payment.status === 'captured' && payment.captured === true) return 'paid';
  if (payment.status === 'failed') return 'failed';
  if (payment.status === 'created' || payment.status === 'authorized' || payment.status === 'pending') {
    return 'pending';
  }
  return 'unknown';
}
