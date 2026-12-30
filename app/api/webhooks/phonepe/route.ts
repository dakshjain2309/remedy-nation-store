import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import {
  PHONEPE_MERCHANT_ORDER_PATTERN,
  extractPhonePeMerchantOrderId,
  getPhonePeConfig,
  mergeOrderPaymentNote,
  verifyPhonePeWebhookAuth,
} from '@/lib/phonepe';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  try {
    const config = getPhonePeConfig();
    if (!config || !config.webhookUsername || !config.webhookPassword) {
      return NextResponse.json(
        { error: 'PhonePe webhook is not configured.' },
        { status: 503 }
      );
    }

    const authHeader = request.headers.get('authorization');
    if (!verifyPhonePeWebhookAuth(authHeader, config.webhookUsername, config.webhookPassword)) {
      return NextResponse.json({ error: 'Unauthorized webhook request.' }, { status: 401 });
    }

    const rawBody = (await request.json().catch(() => null)) as {
      event?: string;
      payload?: {
        merchantOrderId?: string;
        orderId?: string;
        state?: string;
        amount?: number;
        paymentDetails?: Array<{
          transactionId?: string;
          paymentMode?: string;
          state?: string;
        }>;
      };
    } | null;

    const payload = rawBody?.payload;
    const merchantOrderId = String(payload?.merchantOrderId || '').trim();
    if (!PHONEPE_MERCHANT_ORDER_PATTERN.test(merchantOrderId)) {
      return NextResponse.json({ error: 'Invalid merchantOrderId.' }, { status: 400 });
    }

    const supabaseUrl = String(process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
    const serviceKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
    if (!supabaseUrl.startsWith('https://') || !serviceKey || /placeholder/i.test(serviceKey)) {
      return NextResponse.json({ error: 'Order database is not configured.' }, { status: 503 });
    }

    const supabase = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: candidates } = await supabase
      .from('orders')
      .select('id, order_number, total, status, payment_status, notes')
      .like('notes', `%${merchantOrderId}%`)
      .limit(5);

    const order = (candidates || []).find(
      (row) => extractPhonePeMerchantOrderId(row.notes) === merchantOrderId
    );

    if (!order) {
      // Acknowledge cleanly so PhonePe does not endlessly retry unknown test references.
      return NextResponse.json({ received: true, matched: false });
    }

    const state = String(payload?.state || '').toUpperCase();
    const amountPaise = Number(payload?.amount || 0);
    const expectedPaise = Math.round(Number(order.total || 0) * 100);
    const attempts = Array.isArray(payload?.paymentDetails) ? payload.paymentDetails : [];
    const attempt =
      attempts.find((item) => item.state === 'COMPLETED') || attempts[attempts.length - 1];
    const txId = String(attempt?.transactionId || payload?.orderId || '').trim();
    const paymentMode = String(attempt?.paymentMode || '').trim();

    if (state === 'COMPLETED') {
      if (amountPaise !== expectedPaise) {
        console.error(
          'PhonePe webhook amount mismatch:',
          order.order_number,
          'expected',
          expectedPaise,
          'got',
          amountPaise
        );
        return NextResponse.json({ error: 'Amount mismatch.' }, { status: 400 });
      }

      if (order.payment_status !== 'paid') {
        const updatedNotes = mergeOrderPaymentNote(order.notes, {
          optionLabel: `PhonePe Online${paymentMode ? ` (${paymentMode})` : ''} (paid)`,
          phonePeOrderId: payload?.orderId || undefined,
          paymentReference: txId || undefined,
        });
        await supabase
          .from('orders')
          .update({
            payment_status: 'paid',
            status: order.status === 'pending' ? 'processing' : order.status,
            notes: updatedNotes,
          })
          .eq('id', order.id);
      }
    } else if (state === 'FAILED' && order.payment_status === 'pending') {
      const updatedNotes = mergeOrderPaymentNote(order.notes, {
        optionLabel: 'PhonePe Online (failed)',
        phonePeOrderId: payload?.orderId || undefined,
        paymentReference: txId || undefined,
      });
      await supabase
        .from('orders')
        .update({
          payment_status: 'failed',
          notes: updatedNotes,
        })
        .eq('id', order.id);
    }

    return NextResponse.json({ received: true, matched: true, order_number: order.order_number });
  } catch (err) {
    console.error('PhonePe webhook handling failed:', err);
    return NextResponse.json({ error: 'Webhook processing error.' }, { status: 500 });
  }
}
