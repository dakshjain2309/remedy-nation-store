'use server';

import { revalidatePath } from 'next/cache';
import { requireStoreAdmin } from '@/lib/admin/authorization';
import { isArchivableCancelledOrder, parseOrderArchiveSelection } from '@/lib/admin/order-archive-policy';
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

export async function updateOrderStatus(
  _previousState: UpdateOrderStatusState,
  formData: FormData
): Promise<UpdateOrderStatusState> {
  const orderId = formData.get('order_id');
  const status = formData.get('status');

  if (typeof orderId !== 'string' || !ORDER_ID_PATTERN.test(orderId)) {
    return { error: 'Invalid order.' };
  }
  if (
    typeof status !== 'string' ||
    !FULFILLMENT_STATUSES.includes(status as (typeof FULFILLMENT_STATUSES)[number])
  ) {
    return { error: 'Choose a supported fulfilment status.' };
  }

  try {
    const supabase = await requireStoreAdmin();
    const { data, error } = await supabase
      .from('orders')
      .update({ status })
      .eq('id', orderId)
      .is('archived_at', null)
      .select('id')
      .maybeSingle();

    if (error) return { error: `Unable to update order status: ${error.message}` };
    if (!data) return { error: 'Order was not found or cannot be updated.' };

    revalidatePath('/admin/orders');
    revalidatePath(`/admin/orders/${orderId}`);
    return { success: 'Fulfilment status updated.' };
  } catch (error) {
    return {
      error: error instanceof Error
        ? error.message
        : 'Administrator authorization failed.',
    };
  }
}
