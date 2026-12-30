import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { createClient as createServerSupabase } from '@/lib/supabase/server';
import {
  PHONEPE_MERCHANT_ORDER_PATTERN,
  extractPhonePeMerchantOrderId,
  fetchPhonePeOrderStatus,
  getPhonePeConfig,
  mergeOrderPaymentNote,
} from '@/lib/phonepe';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  try {
    const sessionClient = await createServerSupabase();
    const {
      data: { user },
      error: authError,
    } = await sessionClient.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: 'Please sign in to view payment status.' }, { status: 401 });
    }

    const config = getPhonePeConfig();
    if (!config) {
      return NextResponse.json(
        { error: 'PhonePe payment gateway is not configured.' },
        { status: 503 }
      );
    }

    const merchantOrderId = String(
      request.nextUrl.searchParams.get('merchantOrderId') || ''
    ).trim();

    if (!PHONEPE_MERCHANT_ORDER_PATTERN.test(merchantOrderId)) {
      return NextResponse.json({ error: 'Invalid payment reference.' }, { status: 400 });
    }

    const supabaseUrl = String(process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
    const serviceKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
    if (!supabaseUrl.startsWith('https://') || !serviceKey || /placeholder/i.test(serviceKey)) {
      return NextResponse.json({ error: 'Order database is not configured.' }, { status: 503 });
    }

    const supabase = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // merchantOrderId contains only [A-Z0-9-], so LIKE cannot be injected with wildcards.
    const { data: candidates, error } = await supabase
      .from('orders')
      .select('id, user_id, order_number, total, status, payment_status, notes')
      .like('notes', `%${merchantOrderId}%`)
      .limit(5);

    const order = (candidates || []).find(
      (row) => extractPhonePeMerchantOrderId(row.notes) === merchantOrderId
    );

    if (error || !order) {
      return NextResponse.json({ error: 'Order not found for this payment reference.' }, { status: 404 });
    }

    if (order.user_id && order.user_id !== user.id) {
      const { data: isAdmin } = await sessionClient.rpc('is_store_admin');
      if (isAdmin !== true) {
        return NextResponse.json({ error: 'You are not authorized to view this order.' }, { status: 403 });
      }
    }

    // Query PhonePe server-to-server rather than trusting redirect query params.
    const pgStatus = await fetchPhonePeOrderStatus(config, merchantOrderId);
    const expectedPaise = Math.round(Number(order.total || 0) * 100);
    const amountMatches =
      pgStatus.amountPaise === 0 ? false : pgStatus.amountPaise === expectedPaise;

    let resolvedPaymentStatus = order.payment_status as string;
    let resolvedState = pgStatus.state;

    if (pgStatus.state === 'COMPLETED') {
      if (!amountMatches) {
        console.error(
          'PhonePe amount mismatch:',
          order.order_number,
          'expected',
          expectedPaise,
          'got',
          pgStatus.amountPaise
        );
        resolvedState = 'AMOUNT_MISMATCH';
      } else if (order.payment_status !== 'paid') {
        const updatedNotes = mergeOrderPaymentNote(order.notes, {
          optionLabel: `PhonePe Online${pgStatus.paymentMode ? ` (${pgStatus.paymentMode})` : ''} (paid)`,
          phonePeOrderId: pgStatus.orderId || undefined,
          paymentReference: pgStatus.transactionId || undefined,
        });
        await supabase
          .from('orders')
          .update({
            payment_status: 'paid',
            status: order.status === 'pending' ? 'processing' : order.status,
            notes: updatedNotes,
          })
          .eq('id', order.id);
        resolvedPaymentStatus = 'paid';
      }
    } else if (pgStatus.state === 'FAILED' && order.payment_status === 'pending') {
      const updatedNotes = mergeOrderPaymentNote(order.notes, {
        optionLabel: 'PhonePe Online (failed)',
        phonePeOrderId: pgStatus.orderId || undefined,
        paymentReference: pgStatus.transactionId || undefined,
      });
      await supabase
        .from('orders')
        .update({
          payment_status: 'failed',
          notes: updatedNotes,
        })
        .eq('id', order.id);
      resolvedPaymentStatus = 'failed';
    }

    return NextResponse.json(
      {
        order_number: order.order_number,
        merchant_order_id: merchantOrderId,
        total: Number(order.total || 0),
        state: resolvedState,
        payment_status: resolvedPaymentStatus,
        transaction_id: pgStatus.transactionId || null,
        payment_mode: pgStatus.paymentMode || null,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('PhonePe status verification failed:', err);
    return NextResponse.json(
      { error: 'Unable to verify payment status right now.' },
      { status: 502 }
    );
  }
}
