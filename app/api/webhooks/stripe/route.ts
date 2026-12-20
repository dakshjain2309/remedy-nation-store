import { NextRequest, NextResponse } from 'next/server';
import { constructWebhookEvent, getStripe } from '@/lib/stripe';
import { createServiceClient } from '@/lib/supabase/server';

export const runtime = 'nodejs';

function isOrderId(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f-]{36}$/i.test(value);
}

async function findSessionForPaymentIntent(paymentIntentId: string) {
  const stripe = getStripe();
  const sessions = await stripe.checkout.sessions.list({
    payment_intent: paymentIntentId,
    limit: 1,
  });
  return sessions.data[0] ?? null;
}

export async function POST(request: NextRequest) {
  const body = await request.text();
  const signature = request.headers.get('stripe-signature');
  if (!signature) {
    return NextResponse.json({ error: 'No signature' }, { status: 400 });
  }

  let event;
  try {
    event = constructWebhookEvent(Buffer.from(body), signature);
  } catch (error: unknown) {
    console.error(
      'Stripe webhook signature verification failed:',
      error instanceof Error ? error.message : 'Unknown verification error'
    );
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
  }

  const supabase = await createServiceClient();
  try {
    switch (event.type) {
      case 'checkout.session.completed':
      case 'checkout.session.async_payment_succeeded': {
        const session = event.data.object;
        if (session.payment_status !== 'paid' || !isOrderId(session.metadata?.orderId)) {
          break;
        }
        if (
          !session.id ||
          session.amount_total === null ||
          session.currency?.toUpperCase() !== 'EUR'
        ) {
          return NextResponse.json({ error: 'Invalid paid session details' }, { status: 400 });
        }

        const { error } = await supabase.rpc('finalize_online_payment', {
          p_provider: 'stripe',
          p_event_id: event.id,
          p_event_type: event.type,
          p_order_id: session.metadata.orderId,
          p_provider_order_id: session.id,
          p_amount: session.amount_total / 100,
          p_currency: session.currency.toUpperCase(),
        });
        if (error) {
          console.error('Stripe payment finalization failed:', error.code);
          return NextResponse.json({ error: 'Unable to finalize payment' }, { status: 500 });
        }
        break;
      }

      case 'payment_intent.payment_failed': {
        const paymentIntent = event.data.object;
        const session = await findSessionForPaymentIntent(paymentIntent.id);
        const orderId = session?.metadata?.orderId;
        if (session && isOrderId(orderId)) {
          const { error } = await supabase
            .from('orders')
            .update({ payment_status: 'failed' })
            .eq('id', orderId)
            .eq('payment_method', 'stripe')
            .eq('stripe_payment_intent_id', session.id)
            .eq('payment_status', 'pending');
          if (error) throw error;
        }
        break;
      }

      case 'charge.refunded': {
        const charge = event.data.object;
        const paymentIntentId = charge.payment_intent;
        if (typeof paymentIntentId === 'string') {
          const session = await findSessionForPaymentIntent(paymentIntentId);
          const orderId = session?.metadata?.orderId;
          if (session && isOrderId(orderId)) {
            const { error } = await supabase
              .from('orders')
              .update({ payment_status: 'refunded', status: 'refunded' })
              .eq('id', orderId)
              .eq('payment_method', 'stripe')
              .eq('stripe_payment_intent_id', session.id)
              .eq('payment_status', 'paid');
            if (error) throw error;
          }
        }
        break;
      }
    }

    return NextResponse.json({ received: true });
  } catch (error: unknown) {
    console.error(
      'Stripe webhook processing failed:',
      error instanceof Error ? error.message : 'Unknown processing error'
    );
    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 });
  }
}
