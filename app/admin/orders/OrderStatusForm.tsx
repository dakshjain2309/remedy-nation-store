'use client';

import { useActionState } from 'react';
import { updateOrderStatus, type UpdateOrderStatusState } from './actions';
import type { OrderStatus } from '@/types';

const FULFILLMENT_STATUSES: OrderStatus[] = [
  'pending',
  'processing',
  'shipped',
  'delivered',
  'cancelled',
];

const PAYMENT_STATUSES = ['pending', 'paid', 'failed', 'refunded'] as const;

const initialState: UpdateOrderStatusState = {};

export default function OrderStatusForm({
  orderId,
  status,
  paymentStatus,
}: {
  orderId: string;
  status: OrderStatus;
  paymentStatus?: string;
}) {
  const [state, action, pending] = useActionState(updateOrderStatus, initialState);

  if (!FULFILLMENT_STATUSES.includes(status)) {
    return (
      <p className="text-sm text-gray-600">
        Fulfilment status cannot be changed for a {status} order.
      </p>
    );
  }

  return (
    <form action={action} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="order_id" value={orderId} />
      <label className="min-w-40 flex-1 text-sm font-medium text-gray-700">
        Fulfilment status
        <select
          name="status"
          defaultValue={status}
          className="mt-1 block min-h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900"
        >
          {FULFILLMENT_STATUSES.map((value) => (
            <option key={value} value={value}>
              {formatStatus(value)}
            </option>
          ))}
        </select>
      </label>
      <label className="min-w-36 flex-1 text-sm font-medium text-gray-700">
        Payment status
        <select
          name="payment_status"
          defaultValue={paymentStatus || 'pending'}
          className="mt-1 block min-h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm text-gray-900"
        >
          {PAYMENT_STATUSES.map((value) => (
            <option key={value} value={value}>
              {formatStatus(value)}
            </option>
          ))}
        </select>
      </label>
      <button
        type="submit"
        disabled={pending}
        className="min-h-11 cursor-pointer rounded-lg bg-gray-900 px-4 py-2 text-sm font-semibold text-white hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? 'Saving…' : 'Update order'}
      </button>
      {state.error && (
        <p role="alert" className="w-full text-sm text-red-700">{state.error}</p>
      )}
      {state.success && (
        <p role="status" className="w-full text-sm text-green-700">{state.success}</p>
      )}
    </form>
  );
}

function formatStatus(status: string) {
  return status.charAt(0).toUpperCase() + status.slice(1);
}
