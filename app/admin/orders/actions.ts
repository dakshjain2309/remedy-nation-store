'use server';

import { revalidatePath } from 'next/cache';
import { requireStoreAdmin } from '@/lib/admin/authorization';
import { isArchivableCancelledOrder, parseOrderArchiveSelection } from '@/lib/admin/order-archive-policy';
import {
  isSafeHttpsTrackingUrl,
  mergeOrderShippingInfo,
} from '@/lib/orders/shipping-info';
import type { OrderStatus } from '@/types';

const ORDER_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FULFILLMENT_STATUSES = [
  'pending',
  'processing',
  'shipped',
  'delivered',
  'cancelled',
] as const satisfies readonly OrderStatus[];

export type UpdateOrderStatusState = {
  error?: string;
  success?: string;
};

export type ArchiveOrdersState = {
  error?: string;
  success?: string;
};

export async function archiveCancelledOrders(
  _previousState: ArchiveOrdersState,
  formData: FormData
): Promise<ArchiveOrdersState> {
  const selection = parseOrderArchiveSelection(formData.getAll('order_ids'));
  if ('error' in selection) return { error: selection.error };
  const orderIds = selection.ids;

  try {
    const supabase = await requireStoreAdmin();
    const { data: selectedOrders, error: validationError } = await supabase
      .from('orders')
      .select('id, status, archived_at')
      .in('id', orderIds);
    if (validationError) return { error: `Unable to validate orders: ${validationError.message}` };
    if (
      !Array.isArray(selectedOrders) ||
      selectedOrders.length !== orderIds.length ||
      selectedOrders.some((order) => !isArchivableCancelledOrder(order))
    ) {
      return { error: 'Every selected order must exist, be cancelled, and not already be archived.' };
    }

    const { data, error } = await supabase.rpc('admin_archive_cancelled_orders', {
      p_order_ids: orderIds,
    });

    if (error) return { error: `Unable to archive orders: ${error.message}` };
    if (!Array.isArray(data) || data.length !== orderIds.length) {
      return { error: 'The archive operation did not confirm every selected order.' };
    }

    revalidatePath('/admin/orders');
    for (const orderId of orderIds) revalidatePath(`/admin/orders/${orderId}`);
    return { success: `${orderIds.length} cancelled ${orderIds.length === 1 ? 'order' : 'orders'} archived.` };
  } catch (error) {
    return {
      error: error instanceof Error
        ? error.message
        : 'Administrator authorization failed.',
    };
  }
}

const PAYMENT_STATUSES = ['pending', 'paid', 'failed', 'refunded'] as const;

export async function updateOrderStatus(
  _previousState: UpdateOrderStatusState,
  formData: FormData
): Promise<UpdateOrderStatusState> {
  const orderId = formData.get('order_id');
  const status = formData.get('status');
  const rawPaymentStatus = formData.get('payment_status');

  if (typeof orderId !== 'string' || !ORDER_ID_PATTERN.test(orderId)) {
    return { error: 'Invalid order.' };
  }
  if (
    typeof status !== 'string' ||
    !FULFILLMENT_STATUSES.includes(status as (typeof FULFILLMENT_STATUSES)[number])
  ) {
    return { error: 'Choose a supported fulfilment status.' };
  }

  const updatePatch: { status: string; payment_status?: string } = { status };
  if (typeof rawPaymentStatus === 'string' && rawPaymentStatus.trim() !== '') {
    if (!PAYMENT_STATUSES.includes(rawPaymentStatus as (typeof PAYMENT_STATUSES)[number])) {
      return { error: 'Choose a supported payment status.' };
    }
    updatePatch.payment_status = rawPaymentStatus;
  }

  try {
    const supabase = await requireStoreAdmin();
    const { data, error } = await supabase
      .from('orders')
      .update(updatePatch)
      .eq('id', orderId)
      .is('archived_at', null)
      .select('id')
      .maybeSingle();

    if (error) return { error: `Unable to update order status: ${error.message}` };
    if (!data) return { error: 'Order was not found or cannot be updated.' };

    revalidatePath('/admin/orders');
    revalidatePath(`/admin/orders/${orderId}`);
    return { success: 'Order updated.' };
  } catch (error) {
    return {
      error: error instanceof Error
        ? error.message
        : 'Administrator authorization failed.',
    };
  }
}

export type OrderActionState = {
  error?: string;
  success?: string;
};

const ORDER_NUMBER_PATTERN = /^[A-Za-z0-9][A-Za-z0-9\-/_]{1,39}$/;
const ORDER_PREFIX_PATTERN = /^[A-Za-z0-9]{1,12}$/;
const ALLOWED_SEPARATORS = new Set(['-', '/', '']);

export async function cancelOrder(orderId: string): Promise<OrderActionState> {
  if (typeof orderId !== 'string' || !ORDER_ID_PATTERN.test(orderId)) {
    return { error: 'Invalid order ID.' };
  }
  try {
    const supabase = await requireStoreAdmin();
    const { data, error } = await supabase
      .from('orders')
      .update({ status: 'cancelled' })
      .eq('id', orderId)
      .is('archived_at', null)
      .select('id, order_number')
      .maybeSingle();

    if (error) return { error: `Unable to cancel order: ${error.message}` };
    if (!data) return { error: 'Order not found or already archived.' };

    revalidatePath('/admin/orders');
    revalidatePath(`/admin/orders/${orderId}`);
    return { success: `Order ${data.order_number} cancelled.` };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : 'Administrator authorization failed.',
    };
  }
}

export async function deleteOrder(orderId: string): Promise<OrderActionState> {
  if (typeof orderId !== 'string' || !ORDER_ID_PATTERN.test(orderId)) {
    return { error: 'Invalid order ID.' };
  }
  try {
    const adminClient = await requireStoreAdmin();

    // Check order exists first before deleting dependent records.
    const { data: existing, error: fetchError } = await adminClient
      .from('orders')
      .select('id, order_number')
      .eq('id', orderId)
      .maybeSingle();
    if (fetchError) return { error: `Unable to verify order: ${fetchError.message}` };
    if (!existing) return { error: 'Order was not found.' };

    // Remove dependent order audit events (FK ON DELETE RESTRICT) and line items using
    // server service credentials when configured, otherwise the verified admin client.
    const serviceUrl = String(process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
    const serviceKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
    const db =
      serviceUrl.startsWith('https://') && serviceKey && !serviceKey.includes('placeholder')
        ? (await import('@supabase/supabase-js')).createClient(serviceUrl, serviceKey, {
            auth: { persistSession: false, autoRefreshToken: false },
          })
        : adminClient;

    await db.from('order_admin_events').delete().eq('order_id', orderId);
    await db.from('order_items').delete().eq('order_id', orderId);

    const { error: deleteError } = await db.from('orders').delete().eq('id', orderId);
    if (deleteError) {
      return {
        error: `Unable to delete order (${deleteError.message}). You can cancel and archive it instead.`,
      };
    }

    revalidatePath('/admin/orders');
    return { success: `Order ${existing.order_number} permanently deleted.` };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : 'Administrator authorization failed.',
    };
  }
}

export async function updateOrderNumber(
  orderId: string,
  newOrderNumber: string
): Promise<OrderActionState> {
  if (typeof orderId !== 'string' || !ORDER_ID_PATTERN.test(orderId)) {
    return { error: 'Invalid order ID.' };
  }
  const trimmed = typeof newOrderNumber === 'string' ? newOrderNumber.trim() : '';
  if (!ORDER_NUMBER_PATTERN.test(trimmed)) {
    return {
      error: 'Order number must be 2–40 characters using letters, numbers, hyphens, slashes, or underscores.',
    };
  }

  try {
    const supabase = await requireStoreAdmin();
    const { data: conflict } = await supabase
      .from('orders')
      .select('id')
      .eq('order_number', trimmed)
      .neq('id', orderId)
      .maybeSingle();
    if (conflict) {
      return { error: `Order number "${trimmed}" is already used by another order.` };
    }

    const { data, error } = await supabase
      .from('orders')
      .update({ order_number: trimmed })
      .eq('id', orderId)
      .select('id, order_number')
      .maybeSingle();

    if (error) return { error: `Unable to rename order: ${error.message}` };
    if (!data) return { error: 'Order was not found.' };

    revalidatePath('/admin/orders');
    revalidatePath(`/admin/orders/${orderId}`);
    return { success: `Order number updated to ${data.order_number}.` };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : 'Administrator authorization failed.',
    };
  }
}

export type OrderNumberFormatConfig = {
  prefix: string;
  separator: string;
  include_year: boolean;
  padding: number;
  next_sequence: number;
};

export async function saveOrderNumberFormat(
  config: OrderNumberFormatConfig
): Promise<OrderActionState> {
  const prefix = String(config.prefix || '').trim().toUpperCase();
  const separator = String(config.separator ?? '-');
  const includeYear = Boolean(config.include_year);
  const padding = Number(config.padding);
  const nextSequence = Number(config.next_sequence);

  if (!ORDER_PREFIX_PATTERN.test(prefix)) {
    return { error: 'Prefix must be 1–12 letters or digits (e.g. RN or ORD).' };
  }
  if (!ALLOWED_SEPARATORS.has(separator)) {
    return { error: 'Separator must be "-", "/", or blank.' };
  }
  if (!Number.isInteger(padding) || padding < 2 || padding > 8) {
    return { error: 'Number padding must be between 2 and 8 digits.' };
  }
  if (!Number.isInteger(nextSequence) || nextSequence < 1 || nextSequence > 9999999) {
    return { error: 'Starting sequence must be a positive whole number.' };
  }

  try {
    const adminClient = await requireStoreAdmin();
    const serviceUrl = String(process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
    const serviceKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
    const db =
      serviceUrl.startsWith('https://') && serviceKey && !/placeholder/i.test(serviceKey)
        ? (await import('@supabase/supabase-js')).createClient(serviceUrl, serviceKey, {
            auth: { persistSession: false, autoRefreshToken: false },
          })
        : adminClient;

    const { error } = await db.from('store_settings').upsert(
      {
        key: 'order_number_format',
        value: {
          prefix,
          separator,
          include_year: includeYear,
          padding,
          next_sequence: nextSequence,
        },
      },
      { onConflict: 'key' }
    );

    if (error) return { error: `Unable to save order number format: ${error.message}` };
    revalidatePath('/admin/orders');
    return { success: 'Custom order number format saved for new website orders.' };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : 'Administrator authorization failed.',
    };
  }
}

export type SaveOrderShippingInput = {
  orderId: string;
  carrier: string;
  trackingNumber: string;
  trackingUrl: string;
  estimatedDelivery: string;
  shippingNotes: string;
  markAsShipped?: boolean;
};

export async function saveOrderShippingInfo(
  input: SaveOrderShippingInput
): Promise<OrderActionState> {
  if (typeof input.orderId !== 'string' || !ORDER_ID_PATTERN.test(input.orderId)) {
    return { error: 'Invalid order ID.' };
  }

  const trimmedUrl = String(input.trackingUrl || '').trim();
  if (trimmedUrl && !isSafeHttpsTrackingUrl(trimmedUrl)) {
    return { error: 'Tracking link must be a valid https:// URL.' };
  }

  try {
    const supabase = await requireStoreAdmin();
    const { data: existing, error: fetchError } = await supabase
      .from('orders')
      .select('id, status, notes, archived_at')
      .eq('id', input.orderId)
      .maybeSingle();

    if (fetchError) return { error: `Unable to load order: ${fetchError.message}` };
    if (!existing) return { error: 'Order was not found.' };
    if (existing.archived_at) {
      return { error: 'Archived orders cannot be updated.' };
    }

    const updatedNotes = mergeOrderShippingInfo(existing.notes, {
      carrier: input.carrier,
      tracking_number: input.trackingNumber,
      tracking_url: trimmedUrl,
      estimated_delivery: input.estimatedDelivery,
      shipping_notes: input.shippingNotes,
      shipped_at: new Date().toISOString(),
    });

    const patch: { notes: string; status?: OrderStatus } = { notes: updatedNotes };
    if (
      input.markAsShipped &&
      existing.status !== 'shipped' &&
      existing.status !== 'delivered' &&
      existing.status !== 'cancelled'
    ) {
      patch.status = 'shipped';
    }

    const { error: updateError } = await supabase
      .from('orders')
      .update(patch)
      .eq('id', input.orderId)
      .is('archived_at', null);

    if (updateError) {
      return { error: `Unable to save shipping information: ${updateError.message}` };
    }

    revalidatePath('/admin/orders');
    revalidatePath(`/admin/orders/${input.orderId}`);
    revalidatePath(`/account/orders/${input.orderId}`);
    return {
      success:
        patch.status === 'shipped'
          ? 'Shipping details saved and order marked as Shipped.'
          : 'Shipping details saved. Customer can now view them in their account.',
    };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : 'Administrator authorization failed.',
    };
  }
}
