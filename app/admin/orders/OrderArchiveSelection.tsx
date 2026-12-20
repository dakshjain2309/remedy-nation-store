'use client';

import { useActionState, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { formatPrice } from '@/lib/utils';
import { archiveCancelledOrders, type ArchiveOrdersState } from './actions';

type CancelledOrder = {
  id: string;
  order_number: string;
  total: number;
};

const INITIAL_STATE: ArchiveOrdersState = {};

export default function OrderArchiveSelection({
  orders,
}: {
  orders: CancelledOrder[];
}) {
  const [state, action, pending] = useActionState(archiveCancelledOrders, INITIAL_STATE);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectionError, setSelectionError] = useState('');
  const router = useRouter();

  useEffect(() => {
    if (state.success) router.refresh();
  }, [router, state.success]);

  function toggleOrder(orderId: string) {
    setSelectedIds((current) => current.includes(orderId)
      ? current.filter((id) => id !== orderId)
      : [...current, orderId]);
    setSelectionError('');
  }

  function toggleAll() {
    setSelectedIds((current) => current.length === orders.length
      ? []
      : orders.map((order) => order.id));
    setSelectionError('');
  }

  return (
    <form
      action={action}
      onSubmit={(event) => {
        if (selectedIds.length === 0) {
          event.preventDefault();
          setSelectionError('Select at least one cancelled order to archive.');
          return;
        }
        const confirmed = window.confirm(
          `Archive ${selectedIds.length} cancelled ${selectedIds.length === 1 ? 'order' : 'orders'}? ` +
          'Order items, payment records, shipments, and audit history will be preserved.'
        );
        if (!confirmed) event.preventDefault();
      }}
      className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold text-gray-900">Cancelled order cleanup</h2>
          <p className="mt-1 text-sm text-gray-700">
            Archive cancelled orders without deleting items or financial records.
          </p>
        </div>
        <button
          type="submit"
          disabled={pending || selectedIds.length === 0}
          className="min-h-10 rounded-lg bg-gray-900 px-4 py-2 text-sm font-semibold text-white hover:bg-gray-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {pending ? 'Archiving…' : `Archive selected (${selectedIds.length})`}
        </button>
      </div>

      <div className="mt-4 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={toggleAll}
          className="text-sm font-medium text-blue-700 underline"
        >
          {selectedIds.length === orders.length ? 'Clear selection' : 'Select all on this page'}
        </button>
        <span className="text-sm text-gray-600">{orders.length} cancellable on this page</span>
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {orders.map((order) => (
          <label key={order.id} className="flex min-h-11 items-center gap-3 rounded-lg bg-white px-3 py-2 text-sm">
            <input
              type="checkbox"
              name="order_ids"
              value={order.id}
              checked={selectedIds.includes(order.id)}
              onChange={() => toggleOrder(order.id)}
              className="h-4 w-4 rounded border-gray-300"
            />
            <span className="min-w-0 flex-1 truncate font-medium text-gray-900">{order.order_number}</span>
            <span className="shrink-0 text-gray-600">{formatPrice(Number(order.total))}</span>
          </label>
        ))}
      </div>

      {(selectionError || state.error) && (
        <p role="alert" className="mt-3 text-sm text-red-700">{selectionError || state.error}</p>
      )}
      {state.success && (
        <p role="status" className="mt-3 text-sm text-green-800">{state.success}</p>
      )}
    </form>
  );
}
