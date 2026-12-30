'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { cancelOrder, deleteOrder } from '@/app/admin/orders/actions';
import ShippingLabelModal, { type ShippingLabelData } from './ShippingLabelModal';

export default function OrderQuickActions({
  orderId,
  status,
  archived,
  labelData,
}: {
  orderId: string;
  status: string;
  archived: boolean;
  labelData: ShippingLabelData;
}) {
  const router = useRouter();
  const [showLabel, setShowLabel] = useState(false);
  const [confirmMode, setConfirmMode] = useState<'cancel' | 'delete' | null>(null);
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();

  const handleConfirm = () => {
    setError('');
    startTransition(async () => {
      const res =
        confirmMode === 'cancel'
          ? await cancelOrder(orderId)
          : await deleteOrder(orderId);
      if (res.error) {
        setError(res.error);
      } else {
        setConfirmMode(null);
        router.refresh();
      }
    });
  };

  return (
    <div className="flex flex-col items-end gap-1">
      {confirmMode ? (
        <div className="flex items-center justify-end gap-1.5">
          <button
            type="button"
            disabled={pending}
            onClick={handleConfirm}
            className={`min-h-8 cursor-pointer rounded-md px-2.5 py-1 text-[12px] font-semibold text-white disabled:opacity-60 whitespace-nowrap ${
              confirmMode === 'delete'
                ? 'bg-[#b91c1c] hover:bg-[#991b1b]'
                : 'bg-[#b45309] hover:bg-[#92400e]'
            }`}
          >
            {pending ? '…' : confirmMode === 'delete' ? 'Confirm delete' : 'Confirm cancel'}
          </button>
          <button
            type="button"
            onClick={() => {
              setConfirmMode(null);
              setError('');
            }}
            className="min-h-8 cursor-pointer rounded-md border border-[#e5e5e0] px-2 py-1 text-[12px] text-[#5c615a] whitespace-nowrap"
          >
            No
          </button>
        </div>
      ) : (
        <div className="flex items-center justify-end gap-2 whitespace-nowrap">
          <Link
            href={`/admin/orders/${orderId}`}
            className="text-[12px] font-semibold text-[#1c4532] hover:underline dark:text-[#7bc49f]"
          >
            View
          </Link>
          <button
            type="button"
            onClick={() => setShowLabel(true)}
            className="cursor-pointer text-[12px] font-medium text-[#171916] hover:text-[#1c4532] hover:underline dark:text-[#d4d6d0]"
          >
            Label
          </button>
          {!archived && status !== 'cancelled' && (
            <button
              type="button"
              onClick={() => setConfirmMode('cancel')}
              className="cursor-pointer text-[12px] font-medium text-[#92400e] hover:underline dark:text-[#fbbf24]"
            >
              Cancel
            </button>
          )}
          <button
            type="button"
            onClick={() => setConfirmMode('delete')}
            className="cursor-pointer text-[12px] font-medium text-[#b91c1c] hover:underline dark:text-[#f87171]"
          >
            Delete
          </button>
        </div>
      )}

      {error && (
        <span role="alert" className="max-w-52 text-right text-[11px] text-[#b91c1c]">
          {error}
        </span>
      )}

      {showLabel && (
        <ShippingLabelModal label={labelData} onClose={() => setShowLabel(false)} />
      )}
    </div>
  );
}
