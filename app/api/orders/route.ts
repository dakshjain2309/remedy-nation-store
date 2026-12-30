import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { createClient as createServerSupabase } from '@/lib/supabase/server';
import { generateMerchantOrderId, isPhonePeConfigured } from '@/lib/phonepe';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type CheckoutPaymentMethod = 'cod' | 'phonepe';

const ALLOWED_PAYMENT_METHODS = new Set<CheckoutPaymentMethod>([
  'cod',
  'phonepe',
]);

function normalizePaymentReference(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, 64).replace(/[^a-zA-Z0-9\s\-/_]/g, '');
}

export async function POST(request: NextRequest) {
  try {
    const size = Number(request.headers.get('content-length') || 0);
    if (size > 12000) return NextResponse.json({ error: 'Request too large' }, { status: 413 });

    // Require a signed-in customer account before allowing any order placement.
    const sessionClient = await createServerSupabase();
    const {
      data: { user: signedInUser },
      error: sessionError,
    } = await sessionClient.auth.getUser();
    if (sessionError || !signedInUser) {
      return NextResponse.json(
        { error: 'Please sign in to place an order.' },
        { status: 401 }
      );
    }

    const url = String(process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
    const secret = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
    if (!url.startsWith('https://') || !secret || secret.includes('placeholder')) {
      return NextResponse.json({ error: 'Checkout is not configured' }, { status: 503 });
    }

    const body = await request.json();
    const customer = body?.customer;
    const items = body?.items;
    const rawPayment = typeof customer?.payment === 'string' ? customer.payment.trim() : '';

    if (
      !customer ||
      !Array.isArray(items) ||
      items.length < 1 ||
      items.length > 30 ||
      !ALLOWED_PAYMENT_METHODS.has(rawPayment as CheckoutPaymentMethod) ||
      !['email', 'name', 'address', 'city', 'state', 'zip', 'phone'].every(
        (key) =>
          typeof customer[key] === 'string' &&
          customer[key].trim().length > 0 &&
          customer[key].length <= 250
      ) ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email) ||
      !items.every(
        (item: Record<string, unknown>) =>
          typeof item.product_id === 'string' &&
          /^[0-9a-f-]{36}$/i.test(item.product_id) &&
          (item.variant_id == null ||
            (typeof item.variant_id === 'string' && /^[0-9a-f-]{36}$/i.test(item.variant_id))) &&
          Number.isInteger(item.quantity) &&
          Number(item.quantity) >= 1 &&
          Number(item.quantity) <= 20
      )
    ) {
      return NextResponse.json({ error: 'Please check your order details' }, { status: 400 });
    }

    const paymentMethod = rawPayment as CheckoutPaymentMethod;
    if (paymentMethod === 'phonepe' && !isPhonePeConfigured()) {
      return NextResponse.json(
        { error: 'PhonePe online payments are not configured yet. Please choose UPI QR, Bank Transfer, or COD.' },
        { status: 503 }
      );
    }
    const paymentReference = normalizePaymentReference(customer.payment_reference);
    const phonePeMerchantOrderId =
      paymentMethod === 'phonepe' ? generateMerchantOrderId() : null;

    // Service credential stays server-side. The database RPC validates stock/prices
    // and writes address, order and items in one atomic transaction.
    // Pass payment='cod' to satisfy the existing orders CHECK constraint while
    // updating fee/notes cleanly below for UPI QR and Bank Transfer orders.
    const supabase = createClient(url, secret, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await supabase.rpc('place_cod_order', {
      p_customer: {
        email: customer.email.trim(),
        name: customer.name.trim(),
        address: customer.address.trim(),
        city: customer.city.trim(),
        state: customer.state.trim(),
        zip: customer.zip.trim(),
        phone: customer.phone.trim(),
        payment: 'cod',
      },
      p_items: items,
    });

    if (error) {
      console.error('Order RPC failed:', error.code, error.message);
      return NextResponse.json(
        { error: 'Unable to place order. Check stock and try again.' },
        { status: 400 }
      );
    }

    let finalTotal =
      data && typeof data === 'object' && 'total' in data ? Number(data.total) : 0;

    if (
      data &&
      typeof data === 'object' &&
      'order_number' in data &&
      typeof data.order_number === 'string'
    ) {
      const initialOrderNumber = data.order_number;
      let orderNumber = initialOrderNumber;

      // Read server-stored order row so we can adjust prepaid totals accurately
      // (removing the ₹50 COD fee) and preserve the guest email marker in notes.
      const { data: orderRow } = await supabase
        .from('orders')
        .select('id, subtotal, tax, shipping_cost, total, notes, shipping_address_id')
        .eq('order_number', initialOrderNumber)
        .maybeSingle();

      const updatePatch: Record<string, unknown> = {};

      // Apply admin-configured custom order number format if set in store_settings.
      try {
        const { data: formatSetting } = await supabase
          .from('store_settings')
          .select('value')
          .eq('key', 'order_number_format')
          .maybeSingle();
        const cfg = formatSetting?.value as {
          prefix?: unknown;
          separator?: unknown;
          include_year?: unknown;
          padding?: unknown;
          next_sequence?: unknown;
        } | null;
        if (cfg && typeof cfg.prefix === 'string' && /^[A-Za-z0-9]{1,12}$/.test(cfg.prefix.trim())) {
          const prefix = cfg.prefix.trim().toUpperCase();
          const separator =
            typeof cfg.separator === 'string' && ['-', '/', ''].includes(cfg.separator)
              ? cfg.separator
              : '-';
          const includeYear = Boolean(cfg.include_year);
          const padding =
            typeof cfg.padding === 'number' && cfg.padding >= 2 && cfg.padding <= 8
              ? Math.floor(cfg.padding)
              : 4;
          const seq =
            typeof cfg.next_sequence === 'number' && Number.isInteger(cfg.next_sequence) && cfg.next_sequence >= 1
              ? cfg.next_sequence
              : 1;
          const yearPart = includeYear ? `${new Date().getFullYear()}${separator}` : '';
          const candidate = `${prefix}${separator}${yearPart}${String(seq).padStart(padding, '0')}`;
          const { data: collision } = await supabase
            .from('orders')
            .select('id')
            .eq('order_number', candidate)
            .maybeSingle();
          if (!collision) {
            orderNumber = candidate;
            updatePatch.order_number = candidate;
            await supabase
              .from('store_settings')
              .update({
                value: {
                  prefix,
                  separator,
                  include_year: includeYear,
                  padding,
                  next_sequence: seq + 1,
                },
              })
              .eq('key', 'order_number_format');
          }
        }
      } catch (formatError) {
        console.error('Custom order number format skipped:', formatError);
      }

      if (paymentMethod !== 'cod' && orderRow) {
        const subtotal = Number(orderRow.subtotal || 0);
        const tax = Number(orderRow.tax || 0);
        const prepaidTotal = Math.round((subtotal + tax) * 100) / 100;
        finalTotal = prepaidTotal;

        const methodLabel = 'PhonePe Online (pending payment)';
        const baseNotes =
          typeof orderRow.notes === 'string' && orderRow.notes.trim().length > 0
            ? orderRow.notes.trim()
            : `Guest order; customer email: ${customer.email.trim().toLowerCase()}`;
        const noteLines = [baseNotes, `Payment Option: ${methodLabel}`];
        if (phonePeMerchantOrderId) {
          noteLines.push(`PhonePe Merchant Order ID: ${phonePeMerchantOrderId}`);
        }
        if (paymentReference) {
          noteLines.push(`Payment Ref / UTR: ${paymentReference}`);
        }

        updatePatch.shipping_cost = 0;
        updatePatch.total = prepaidTotal;
        updatePatch.payment_status = 'pending';
        updatePatch.notes = noteLines.join('\n');
      }

      // Always attach the newly created order and shipping address to the signed-in customer.
      updatePatch.user_id = signedInUser.id;
      if (orderRow?.shipping_address_id) {
        try {
          await supabase
            .from('addresses')
            .update({ user_id: signedInUser.id })
            .eq('id', orderRow.shipping_address_id)
            .is('user_id', null);
        } catch (linkError) {
          console.error('Failed to link address to signed-in user:', linkError);
        }
      }

      if (Object.keys(updatePatch).length > 0) {
        await supabase.from('orders').update(updatePatch).eq('order_number', initialOrderNumber);
      }

      return NextResponse.json(
        {
          order_number: orderNumber,
          total: finalTotal,
          payment_method: paymentMethod,
          payment_status: 'pending',
          payment_reference: paymentReference || null,
          phonepe_merchant_order_id: phonePeMerchantOrderId,
        },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    return NextResponse.json(data, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('Checkout request failed:', error);
    return NextResponse.json({ error: 'Checkout is temporarily unavailable' }, { status: 500 });
  }
}
