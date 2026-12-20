import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import Razorpay from 'razorpay';
import { getCloudflareContext } from '@opennextjs/cloudflare';
import { createClient as createServerClient } from '@/lib/supabase/server';
import { isAllowedSupabaseUrl } from '@/lib/supabase/url';
import {
  validateCheckoutCustomer,
  validateCheckoutItems,
  toRazorpaySubunits,
  UUID_PATTERN,
} from '@/lib/checkout/policy';
import { getRazorpayRuntimeConfig } from '@/lib/payments/razorpay-config';
import { buildRazorpayOrderRequest } from '@/lib/payments/razorpay';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type RuntimeEnv = {
  NEXT_PUBLIC_SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  RAZORPAY_KEY_ID?: string;
  RAZORPAY_KEY_SECRET?: string;
  COD_RATE_LIMITER?: { limit: (options: { key: string }) => Promise<{ success: boolean }> };
};

const localRateLimit = new Map<string, { count: number; resetAt: number }>();
const LOCAL_RATE_LIMIT = 10;
const LOCAL_RATE_WINDOW_MS = 60_000;

async function getRuntimeEnv(): Promise<RuntimeEnv> {
  let env: RuntimeEnv = {};
  try {
    const context = await getCloudflareContext({ async: true });
    env = context.env as RuntimeEnv;
  } catch {
    // Local Next.js development does not always have a Cloudflare context.
  }
  return {
    NEXT_PUBLIC_SUPABASE_URL: env.NEXT_PUBLIC_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY,
    RAZORPAY_KEY_ID: env.RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_ID,
    RAZORPAY_KEY_SECRET: env.RAZORPAY_KEY_SECRET || process.env.RAZORPAY_KEY_SECRET,
    COD_RATE_LIMITER: env.COD_RATE_LIMITER,
  };
}

async function checkRateLimit(request: NextRequest, limiter: RuntimeEnv['COD_RATE_LIMITER']): Promise<boolean> {
  const visitorIP = request.headers.get('cf-connecting-ip') ??
    (process.env.NODE_ENV !== 'production'
      ? request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'local-development'
      : null);
  if (!visitorIP) return false;
  if (limiter) {
    const result = await limiter.limit({ key: `storefront-checkout:${visitorIP}` });
    return result.success;
  }
  if (process.env.NODE_ENV === 'production') return false;

  const now = Date.now();
  const current = localRateLimit.get(visitorIP);
  if (current && current.resetAt > now && current.count >= LOCAL_RATE_LIMIT) return false;
  localRateLimit.set(
    visitorIP,
    current && current.resetAt > now
      ? { count: current.count + 1, resetAt: current.resetAt }
      : { count: 1, resetAt: now + LOCAL_RATE_WINDOW_MS }
  );
  return true;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function POST(request: NextRequest) {
  try {
    const contentLength = Number(request.headers.get('content-length') ?? 0);
    if (contentLength > 12_000) {
      return NextResponse.json({ error: 'Request too large' }, { status: 413 });
    }
    const rawBody = await request.text();
    if (rawBody.length > 12_000) {
      return NextResponse.json({ error: 'Request too large' }, { status: 413 });
    }

    let body: unknown;
    try {
      body = JSON.parse(rawBody) as unknown;
    } catch {
      return NextResponse.json({ error: 'Invalid checkout request' }, { status: 400 });
    }
    if (!isRecord(body)) {
      return NextResponse.json({ error: 'Invalid checkout request' }, { status: 400 });
    }

    const paymentMethod = body.payment_method;
    if (paymentMethod !== 'cod' && paymentMethod !== 'razorpay') {
      return NextResponse.json({ error: 'Choose a supported payment method' }, { status: 400 });
    }
    const requestId = body.checkout_request_id;
    const confirmationToken = body.confirmation_token;
    if (typeof requestId !== 'string' || !UUID_PATTERN.test(requestId) ||
        typeof confirmationToken !== 'string' || !/^[a-f0-9]{64}$/i.test(confirmationToken)) {
      return NextResponse.json({ error: 'Invalid checkout session. Please retry.' }, { status: 400 });
    }

    const customerResult = validateCheckoutCustomer(body.customer);
    const itemsResult = validateCheckoutItems(body.items);
    if (!customerResult.customer || !itemsResult.items) {
      return NextResponse.json({
        error: customerResult.error || itemsResult.error || 'Check your checkout details.',
      }, { status: 400 });
    }

    const env = await getRuntimeEnv();
    const razorpayConfig = await getRazorpayRuntimeConfig();
    const url = razorpayConfig.supabaseUrl || (env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
    const serviceKey = razorpayConfig.serviceRoleKey || (env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
    if (!isAllowedSupabaseUrl(url) || !serviceKey || serviceKey.includes('placeholder')) {
      return NextResponse.json({ error: 'Checkout is not configured' }, { status: 503 });
    }
    if (paymentMethod === 'razorpay' &&
        (!razorpayConfig.keyId || !razorpayConfig.keySecret)) {
      return NextResponse.json({ error: 'Online payment is not configured yet' }, { status: 503 });
    }
    if (!(await checkRateLimit(request, env.COD_RATE_LIMITER))) {
      return NextResponse.json(
        { error: 'Too many checkout attempts or checkout protection is unavailable.' },
        { status: process.env.NODE_ENV === 'production' ? 503 : 429 }
      );
    }

    const userClient = await createServerClient();
    const { data: { user } } = await userClient.auth.getUser();

    const serviceClient = createSupabaseClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const tokenHash = createHash('sha256').update(confirmationToken).digest('hex');
    const { data: rawOrder, error: createError } = await serviceClient.rpc('create_storefront_order', {
      p_customer: customerResult.customer,
      p_items: itemsResult.items,
      p_payment_method: paymentMethod,
      p_checkout_request_id: requestId,
      p_confirmation_token_hash: tokenHash,
      p_user_id: user?.id ?? null,
    });
    if (createError) {
      console.error('Storefront order creation failed:', createError.code, createError.message);
      return NextResponse.json(
        { error: 'Unable to place this order. Check product availability and try again.' },
        { status: 409 }
      );
    }
    if (!isRecord(rawOrder) || typeof rawOrder.order_id !== 'string' ||
        typeof rawOrder.order_number !== 'string' || typeof rawOrder.total !== 'number') {
      console.error('Storefront order RPC returned an invalid response');
      return NextResponse.json({ error: 'Unable to place this order' }, { status: 500 });
    }

    let providerOrderId: string | null = null;
    if (paymentMethod === 'razorpay') {
      if (typeof rawOrder.razorpay_order_id === 'string') {
        providerOrderId = rawOrder.razorpay_order_id;
      } else {
        const razorpay = new Razorpay({
          key_id: razorpayConfig.keyId,
          key_secret: razorpayConfig.keySecret,
        });
        const orderRequest = buildRazorpayOrderRequest({
          id: rawOrder.order_id,
          orderNumber: rawOrder.order_number,
          amountSubunits: toRazorpaySubunits(rawOrder.total),
        });
        const providerOrder = await razorpay.orders.create(orderRequest);
        if (providerOrder.amount !== orderRequest.amount ||
            providerOrder.currency !== orderRequest.currency ||
            !/^order_[A-Za-z0-9]+$/.test(providerOrder.id)) {
          console.error('Razorpay returned mismatched order details');
          return NextResponse.json({ error: 'Unable to start online payment' }, { status: 502 });
        }
        providerOrderId = providerOrder.id;
        const { error: bindError } = await serviceClient.rpc('bind_razorpay_payment_order', {
          p_order_id: rawOrder.order_id,
          p_razorpay_order_id: providerOrderId,
        });
        if (bindError) {
          console.error('Razorpay order binding failed:', bindError.code);
          return NextResponse.json({ error: 'Unable to start online payment' }, { status: 409 });
        }
      }
    }

    const response = NextResponse.json({
      order_id: rawOrder.order_id,
      order_number: rawOrder.order_number,
      total: rawOrder.total,
      payment_method: paymentMethod,
      payment_status: rawOrder.payment_status,
      ...(providerOrderId ? {
        razorpay_order_id: providerOrderId,
        amount: toRazorpaySubunits(rawOrder.total),
        currency: 'INR',
        key_id: razorpayConfig.keyId,
      } : {}),
    }, { headers: { 'Cache-Control': 'private, no-store' } });

    response.cookies.set(`rn_order_${rawOrder.order_id}`, confirmationToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: `/api/orders/${rawOrder.order_id}`,
      maxAge: 60 * 60 * 24 * 30,
    });
    return response;
  } catch (error) {
    console.error('Storefront checkout failed:', error);
    return NextResponse.json({ error: 'Checkout is temporarily unavailable' }, { status: 500 });
  }
}
