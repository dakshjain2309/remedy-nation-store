'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  cancelOrder,
  deleteOrder,
  updateOrderNumber,
} from '@/app/admin/orders/actions';
import ShippingLabelModal, { type ShippingLabelData } from './ShippingLabelModal';

export default function OrderActionsBar({
  orderId,
  orderNumber,
  status,
  archived,
  labelData,
}: {
  orderId: string;
  orderNumber: string;
  status: string;
  archived: boolean;
  labelData: ShippingLabelData;
}) {
  const router = useRouter();
  const [showLabel, setShowLabel] = useState(false);
  const [editingNumber, setEditingNumber] = useState(false);
  const [draftNumber, setDraftNumber] = useState(orderNumber);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [feedback, setFeedback] = useState<{ msg: string; tone: 'success' | 'error' } | null>(null);
  const [pending, startTransition] = useTransition();

  const handleRename = (event: React.FormEvent) => {
    event.preventDefault();
    setFeedback(null);
    startTransition(async () => {
      const res = await updateOrderNumber(orderId, draftNumber);
      if (res.error) {
        setFeedback({ msg: res.error, tone: 'error' });
      } else {
        setFeedback({ msg: res.success || 'Order number updated.', tone: 'success' });
        setEditingNumber(false);
        router.refresh();
      }
    });
  };

  const handleCancel = () => {
    setFeedback(null);
    startTransition(async () => {
      const res = await cancelOrder(orderId);
      if (res.error) {
        setFeedback({ msg: res.error, tone: 'error' });
      } else {
        setFeedback({ msg: res.success || 'Order cancelled.', tone: 'success' });
        setConfirmCancel(false);
        router.refresh();
      }
    });
  };

  const handleDelete = () => {
    setFeedback(null);
    startTransition(async () => {
      const res = await deleteOrder(orderId);
      if (res.error) {
        setFeedback({ msg: res.error, tone: 'error' });
        setConfirmDelete(false);
      } else {
        router.push('/admin/orders');
        router.refresh();
      }
    });
  };

  return (
    <div className="mt-4 space-y-3 rounded-xl border border-[#e5e5e0] bg-white p-4">
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => setShowLabel(true)}
          className="min-h-10 cursor-pointer rounded-lg bg-[#1c4532] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#153526] whitespace-nowrap"
        >
          Print Shipping Label
        </button>

        <button
          type="button"
          onClick={() => {
            setDraftNumber(orderNumber);
            setEditingNumber((v) => !v);
            setConfirmCancel(false);
            setConfirmDelete(false);
          }}
          className="min-h-10 cursor-pointer rounded-lg border border-[#e5e5e0] bg-white px-4 py-2 text-[13px] font-medium text-[#171916] hover:bg-[#f6f6f4] whitespace-nowrap"
        >
          {editingNumber ? 'Close Order # Editor' : 'Customize Order #'}
        </button>

        {!archived && status !== 'cancelled' && (
          confirmCancel ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={pending}
                onClick={handleCancel}
                className="min-h-10 cursor-pointer rounded-lg bg-[#b45309] px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-[#92400e] disabled:opacity-60 whitespace-nowrap"
              >
                {pending ? 'Cancelling…' : 'Confirm Cancel'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmCancel(false)}
                className="min-h-10 cursor-pointer rounded-lg border border-[#e5e5e0] px-3 py-2 text-[13px] text-[#5c615a] whitespace-nowrap"
              >
                Keep
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setConfirmCancel(true);
                setConfirmDelete(false);
                setEditingNumber(false);
              }}
              className="min-h-10 cursor-pointer rounded-lg border border-[#b45309]/40 bg-white px-4 py-2 text-[13px] font-medium text-[#92400e] hover:bg-[#fffbeb] whitespace-nowrap"
            >
              Cancel Order
            </button>
          )
        )}

        {confirmDelete ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={pending}
              onClick={handleDelete}
              className="min-h-10 cursor-pointer rounded-lg bg-[#b91c1c] px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-[#991b1b] disabled:opacity-60 whitespace-nowrap"
            >
              {pending ? 'Deleting…' : 'Confirm Permanent Delete'}
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="min-h-10 cursor-pointer rounded-lg border border-[#e5e5e0] px-3 py-2 text-[13px] text-[#5c615a] whitespace-nowrap"
            >
              Keep
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              setConfirmDelete(true);
              setConfirmCancel(false);
              setEditingNumber(false);
            }}
            className="min-h-10 cursor-pointer rounded-lg border border-[#b91c1c]/35 bg-white px-4 py-2 text-[13px] font-medium text-[#b91c1c] hover:bg-[#fef2f2] whitespace-nowrap"
          >
            Delete Order
          </button>
        )}
      </div>

      {editingNumber && (
        <form onSubmit={handleRename} className="flex flex-wrap items-end gap-3 border-t border-[#e5e5e0] pt-3">
          <label className="min-w-56 flex-1 text-[12px] font-medium text-[#171916]">
            New custom order number
            <input
              type="text"
              value={draftNumber}
              maxLength={40}
              onChange={(e) => setDraftNumber(e.target.value)}
              placeholder="e.g. RN-2026-0001"
              className="mt-1 min-h-10 w-full rounded-lg border border-[#e5e5e0] bg-white px-3 font-mono-num text-[13px] text-[#171916]"
            />
          </label>
          <button
            type="submit"
            disabled={pending}
            className="min-h-10 cursor-pointer rounded-lg bg-[#1c4532] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#153526] disabled:opacity-60"
          >
            {pending ? 'Saving…' : 'Save Order #'}
          </button>
        </form>
      )}

      {feedback && (
        <p
          role={feedback.tone === 'error' ? 'alert' : 'status'}
          className={`rounded-lg px-3 py-2 text-[13px] font-medium ${
            feedback.tone === 'error'
              ? 'bg-[#fef2f2] text-[#b91c1c]'
              : 'bg-[#edf3ef] text-[#1c4532]'
          }`}
        >
          {feedback.msg}
        </p>
      )}

      {showLabel && (
        <ShippingLabelModal label={labelData} onClose={() => setShowLabel(false)} />
      )}
    </div>
  );
}
