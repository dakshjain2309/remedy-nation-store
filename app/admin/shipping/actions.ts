'use server';

import { revalidatePath } from 'next/cache';
import { requireStoreAdmin } from '@/lib/admin/authorization';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SHIPMENT_ID_STATUSES = [
  'ready',
  'shipped',
  'in_transit',
  'out_for_delivery',
  'delivered',
  'returned',
  'cancelled',
] as const;

export type ShipmentActionState = {
  error?: string;
  success?: string;
};

type ShipmentFields = {
  orderId: string;
  courierName: string;
  trackingNumber: string;
  trackingUrl: string | null;
  status: (typeof SHIPMENT_ID_STATUSES)[number];
  dispatchedAt: string | null;
  deliveredAt: string | null;
};

function getShipmentFields(formData: FormData): ShipmentFields | string {
  const orderId = formData.get('order_id');
  const courierValue = formData.get('courier_name');
  const trackingNumberValue = formData.get('tracking_number');
  const trackingUrlValue = formData.get('tracking_url');
  const statusValue = formData.get('status');
  const dispatchedValue = formData.get('dispatched_at');
  const deliveredValue = formData.get('delivered_at');

  if (typeof orderId !== 'string' || !UUID_PATTERN.test(orderId)) {
    return 'Invalid order.';
  }
  if (typeof courierValue !== 'string') return 'Courier name is required.';
  const courierName = courierValue.trim();
  if (!courierName || courierName.length > 200) {
    return 'Courier name must be between 1 and 200 characters.';
  }
  if (typeof trackingNumberValue !== 'string') {
    return 'Tracking number is required.';
  }
  const trackingNumber = trackingNumberValue.trim();
  if (!trackingNumber || trackingNumber.length > 200) {
    return 'Tracking number must be between 1 and 200 characters.';
  }
  if (
    typeof statusValue !== 'string' ||
    !SHIPMENT_ID_STATUSES.includes(statusValue as (typeof SHIPMENT_ID_STATUSES)[number])
  ) {
    return 'Choose a supported shipment status.';
  }

  let trackingUrl: string | null = null;
  if (typeof trackingUrlValue !== 'string') return 'Invalid tracking URL.';
  const rawUrl = trackingUrlValue.trim();
  if (rawUrl) {
    if (rawUrl.length > 2048) return 'Tracking URL must be 2048 characters or fewer.';
    try {
      const url = new URL(rawUrl);
      if (
        url.protocol !== 'https:' ||
        !url.hostname ||
        url.username ||
        url.password
      ) {
        return 'Tracking URL must be a valid HTTPS URL without embedded credentials.';
      }
      trackingUrl = url.toString();
    } catch {
      return 'Enter a valid HTTPS tracking URL.';
    }
  }

  if (
    typeof dispatchedValue !== 'string' ||
    typeof deliveredValue !== 'string'
  ) {
    return 'Invalid shipment dates.';
  }
  const dispatchedAt = parseDateOnly(dispatchedValue);
  if (dispatchedAt === undefined) return 'Enter a valid dispatch date.';
  const deliveredAt = parseDateOnly(deliveredValue);
  if (deliveredAt === undefined) return 'Enter a valid delivery date.';
  if (deliveredAt && (!dispatchedAt || deliveredAt < dispatchedAt)) {
    return 'Delivery date must be on or after the dispatch date.';
  }

  return {
    orderId,
    courierName,
    trackingNumber,
    trackingUrl,
    status: statusValue as ShipmentFields['status'],
    dispatchedAt,
    deliveredAt,
  };
}

function parseDateOnly(value: string): string | null | undefined {
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    return undefined;
  }
  return date.toISOString();
}

function revalidateShipmentPages(orderId: string) {
  revalidatePath('/admin/shipping');
  revalidatePath('/admin/orders');
  revalidatePath(`/admin/orders/${orderId}`);
}

function databaseErrorMessage(error: { code?: string; message: string }) {
  if (error.code === '23505') {
    return 'A shipment already exists for this order. Reload the page to edit it.';
  }
  if (error.code === '23503') return 'The selected order no longer exists.';
  return `Unable to save shipment: ${error.message}`;
}

export async function createShipment(
  _previousState: ShipmentActionState,
  formData: FormData
): Promise<ShipmentActionState> {
  const fields = getShipmentFields(formData);
  if (typeof fields === 'string') return { error: fields };

  try {
    const supabase = await requireStoreAdmin();
    const { data: order, error: orderError } = await supabase
      .from('orders')
      .select('id')
      .eq('id', fields.orderId)
      .maybeSingle();

    if (orderError) {
      return { error: 'Unable to verify that the selected order exists.' };
    }
    if (!order) {
      return { error: 'The selected order does not exist.' };
    }

    const { error } = await supabase.from('shipments').insert({
      order_id: fields.orderId,
      courier_name: fields.courierName,
      tracking_number: fields.trackingNumber,
      tracking_url: fields.trackingUrl,
      status: fields.status,
      dispatched_at: fields.dispatchedAt,
      delivered_at: fields.deliveredAt,
    });

    if (error) return { error: databaseErrorMessage(error) };
    revalidateShipmentPages(fields.orderId);
    return { success: 'Shipment created.' };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : 'Administrator access is required.',
    };
  }
}

export async function updateShipment(
  _previousState: ShipmentActionState,
  formData: FormData
): Promise<ShipmentActionState> {
  const shipmentId = formData.get('shipment_id');
  if (typeof shipmentId !== 'string' || !UUID_PATTERN.test(shipmentId)) {
    return { error: 'Invalid shipment.' };
  }

  const fields = getShipmentFields(formData);
  if (typeof fields === 'string') return { error: fields };

  try {
    const supabase = await requireStoreAdmin();
    const { data, error } = await supabase
      .from('shipments')
      .update({
        courier_name: fields.courierName,
        tracking_number: fields.trackingNumber,
        tracking_url: fields.trackingUrl,
        status: fields.status,
        dispatched_at: fields.dispatchedAt,
        delivered_at: fields.deliveredAt,
      })
      .eq('id', shipmentId)
      .eq('order_id', fields.orderId)
      .select('id')
      .maybeSingle();

    if (error) return { error: databaseErrorMessage(error) };
    if (!data) return { error: 'Shipment was not found or cannot be updated.' };
    revalidateShipmentPages(fields.orderId);
    return { success: 'Shipment updated.' };
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : 'Administrator access is required.',
    };
  }
}
