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
  const [confirming, setConfirming] = useState(false);
  const router = useRouter();

  useEffect(() => {
    if (state.success) {
      const id = window.requestAnimationFrame(() => setConfirming(false));
      router.refresh();
      return () => window.cancelAnimationFrame(id);
    }
    return undefined;
  }, [router, state.success]);

  function toggleOrder(orderId: string) {
    setSelectedIds((current) =>
      current.includes(orderId)
        ? current.filter((id) => id !== orderId)
        : [...current, orderId]
    );
    setSelectionError('');
    setConfirming(false);
  }

  function toggleAll() {
    setSelectedIds((current) =>
      current.length === orders.length ? [] : orders.map((order) => order.id)
    );
    setSelectionError('');
    setConfirming(false);
  }

  return (
    <form
      action={action}
      onSubmit={(event) => {
        if (selectedIds.length === 0) {
          event.preventDefault();
          setSelectionError('Select at least one cancelled order to remove from active view.');
          return;
        }
        if (!confirming) {
          event.preventDefault();
          setConfirming(true);
        }
      }}
      className="mt-6 rounded-xl border border-[#b45309]/25 bg-[#fffbeb] p-5 dark:border-[#f59e0b]/25 dark:bg-[#241f14]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold text-[#171916] dark:text-[#f1f2ee]">
            Cancelled order cleanup
          </h2>
          <p className="mt-1 text-[13px] text-[#5c615a] dark:text-[#c7c2b2]">
            Remove cancelled orders from your active order list. Order items, payment records, shipments, and audit history will be preserved.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {confirming ? (
            <>
              <button
                type="submit"
                disabled={pending}
                className="min-h-9 rounded-lg bg-[#b91c1c] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#991b1b] disabled:opacity-50 cursor-pointer"
              >
                {pending ? 'Removing…' : `Confirm remove (${selectedIds.length})`}
              </button>
              <button
                type="button"
                onClick={() => setConfirming(false)}
                className="min-h-9 rounded-lg border border-[#e5e5e0] bg-white px-3 text-[13px] font-medium text-[#171916] dark:border-[#2a2f2c] dark:bg-[#181b19] dark:text-[#f1f2ee] cursor-pointer"
              >
                Cancel
              </button>
            </>
          ) : (
            <button
              type="submit"
              disabled={pending || selectedIds.length === 0}
              className="min-h-9 rounded-lg bg-[#1c4532] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#153526] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#3d7a5c] cursor-pointer"
            >
              Remove selected ({selectedIds.length})
            </button>
          )}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={toggleAll}
          className="text-[13px] font-semibold text-[#1c4532] hover:underline dark:text-[#7bc49f] cursor-pointer"
        >
          {selectedIds.length === orders.length ? 'Clear selection' : 'Select all on this page'}
        </button>
        <span className="text-[13px] text-[#5c615a] dark:text-[#c7c2b2]">
          {orders.length} cancelled on this page
        </span>
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {orders.map((order) => (
          <label
            key={order.id}
            className="flex min-h-10 items-center gap-3 rounded-lg border border-[#e5e5e0] bg-white px-3 py-2 text-[13px] dark:border-[#2a2f2c] dark:bg-[#181b19]"
          >
            <input
              type="checkbox"
              name="order_ids"
              value={order.id}
              checked={selectedIds.includes(order.id)}
              onChange={() => toggleOrder(order.id)}
              className="h-4 w-4 accent-[#1c4532] dark:accent-[#3d7a5c]"
            />
            <span className="font-mono-num min-w-0 flex-1 truncate font-medium text-[#171916] dark:text-[#f1f2ee]">
              {order.order_number}
            </span>
            <span className="font-mono-num shrink-0 text-[#5c615a] dark:text-[#9aa097]">
              {formatPrice(Number(order.total))}
            </span>
          </label>
        ))}
      </div>

      {(selectionError || state.error) && (
        <p role="alert" className="mt-3 text-[13px] font-medium text-[#b91c1c] dark:text-[#f87171]">
          {selectionError || state.error}
        </p>
      )}
      {state.success && (
        <p role="status" className="mt-3 text-[13px] font-medium text-[#15803d] dark:text-[#4ade80]">
          {state.success}
        </p>
      )}
    </form>
  );
}
