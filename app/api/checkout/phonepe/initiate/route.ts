import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { createClient as createServerSupabase } from '@/lib/supabase/server';
import {
  PHONEPE_MERCHANT_ORDER_PATTERN,
  createPhonePeCheckoutPayment,
  extractPhonePeMerchantOrderId,
  getPhonePeConfig,
  resolveSiteOrigin,
} from '@/lib/phonepe';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  try {
    const sessionClient = await createServerSupabase();
    const {
      data: { user },
      error: authError,
    } = await sessionClient.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: 'Please sign in to pay for this order.' }, { status: 401 });
    }

    const config = getPhonePeConfig();
    if (!config) {
      return NextResponse.json(
        { error: 'PhonePe payment gateway is not configured yet.' },
        { status: 503 }
      );
    }

    const supabaseUrl = String(process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
    const serviceKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
    if (!supabaseUrl.startsWith('https://') || !serviceKey || /placeholder/i.test(serviceKey)) {
      return NextResponse.json({ error: 'Order database is not configured.' }, { status: 503 });
    }

    const body = (await request.json().catch(() => null)) as {
      order_number?: unknown;
      merchant_order_id?: unknown;
    } | null;

    const orderNumber = typeof body?.order_number === 'string' ? body.order_number.trim() : '';
    const merchantOrderId =
      typeof body?.merchant_order_id === 'string' ? body.merchant_order_id.trim() : '';

    if (
      !orderNumber ||
      orderNumber.length > 40 ||
      !PHONEPE_MERCHANT_ORDER_PATTERN.test(merchantOrderId)
    ) {
      return NextResponse.json({ error: 'Invalid payment initiation request.' }, { status: 400 });
    }

    const origin = resolveSiteOrigin(
      request.headers.get('origin'),
      request.headers.get('x-forwarded-host') || request.headers.get('host')
    );
    if (!origin) {
      return NextResponse.json(
        { error: 'Site URL is not configured for payment redirects.' },
        { status: 500 }
      );
    }

    const supabase = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: order, error } = await supabase
      .from('orders')
      .select('id, user_id, order_number, total, payment_status, status, notes')
      .eq('order_number', orderNumber)
      .maybeSingle();

    if (error || !order) {
      return NextResponse.json({ error: 'Order not found.' }, { status: 404 });
    }

    if (order.user_id && order.user_id !== user.id) {
      return NextResponse.json({ error: 'You are not authorized to pay for this order.' }, { status: 403 });
    }

    // Require exact match with the unguessable merchantOrderId issued at order creation.
    const storedMerchantOrderId = extractPhonePeMerchantOrderId(order.notes);
    if (!storedMerchantOrderId || storedMerchantOrderId !== merchantOrderId) {
      return NextResponse.json({ error: 'Unauthorized payment reference.' }, { status: 403 });
    }

    if (order.payment_status === 'paid') {
      return NextResponse.json(
        { error: 'This order is already paid.', alreadyPaid: true },
        { status: 409 }
      );
    }
    if (order.status === 'cancelled') {
      return NextResponse.json({ error: 'This order has been cancelled.' }, { status: 400 });
    }

    const amountPaise = Math.round(Number(order.total || 0) * 100);
    if (!Number.isInteger(amountPaise) || amountPaise < 100) {
      return NextResponse.json({ error: 'Order amount is invalid for online payment.' }, { status: 400 });
    }

    const redirectUrl = `${origin}/checkout/phonepe/return?merchantOrderId=${encodeURIComponent(
      merchantOrderId
    )}`;

    const payment = await createPhonePeCheckoutPayment(config, {
      merchantOrderId,
      amountPaise,
      redirectUrl,
      message: `Payment for Remedy Nation order ${order.order_number}`,
    });

    return NextResponse.json(
      {
        redirectUrl: payment.redirectUrl,
        merchantOrderId,
        orderNumber: order.order_number,
        env: config.env,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('PhonePe initiate failed:', err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Unable to start PhonePe payment right now.',
      },
      { status: 502 }
    );
  }
}
