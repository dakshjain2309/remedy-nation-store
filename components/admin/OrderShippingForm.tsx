'use client';

import { useState, useTransition } from 'react';
import { saveOrderShippingInfo } from '@/app/admin/orders/actions';
import type { OrderShippingInfo } from '@/lib/orders/shipping-info';

type OrderShippingFormProps = {
  orderId: string;
  initialInfo: OrderShippingInfo;
  currentStatus: string;
  archived?: boolean;
};

const INPUT_CLASS =
  'mt-1 w-full rounded-lg border border-[#d9d4c7] bg-white px-3 py-2 text-sm text-[#171916] placeholder:text-[#7c7f77] focus:border-[#1c4532] focus:outline-none disabled:bg-[#f6f6f4] disabled:text-[#5c615a]';

export default function OrderShippingForm({
  orderId,
  initialInfo,
  currentStatus,
  archived = false,
}: OrderShippingFormProps) {
  const [carrier, setCarrier] = useState(initialInfo.carrier);
  const [trackingNumber, setTrackingNumber] = useState(initialInfo.tracking_number);
  const [trackingUrl, setTrackingUrl] = useState(initialInfo.tracking_url);
  const [estimatedDelivery, setEstimatedDelivery] = useState(initialInfo.estimated_delivery);
  const [shippingNotes, setShippingNotes] = useState(initialInfo.shipping_notes);
  const [markAsShipped, setMarkAsShipped] = useState(
    currentStatus !== 'shipped' && currentStatus !== 'delivered' && currentStatus !== 'cancelled'
  );
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);

    startTransition(async () => {
      const result = await saveOrderShippingInfo({
        orderId,
        carrier,
        trackingNumber,
        trackingUrl,
        estimatedDelivery,
        shippingNotes,
        markAsShipped: markAsShipped && currentStatus !== 'delivered' && currentStatus !== 'cancelled',
      });
      if (result.error) {
        setMessage({ type: 'error', text: result.error });
      } else {
        setMessage({
          type: 'success',
          text: result.success || 'Shipping information saved for the customer.',
        });
      }
    });
  }

  return (
    <section className="rounded-xl border border-[#e5e1d6] bg-white p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-[#1c4532]">Shipping &amp; Tracking</h2>
          <p className="mt-0.5 text-xs text-[#5c615a]">
            Save courier and tracking details. Customers can view this directly inside their account.
          </p>
        </div>
        {initialInfo.shipped_at && (
          <span className="rounded border border-[#1c4532]/20 bg-[#edf3ef] px-2 py-0.5 text-[11px] font-medium text-[#1c4532]">
            Updated {formatTimestamp(initialInfo.shipped_at)}
          </span>
        )}
      </div>

      <form onSubmit={handleSubmit} className="mt-4 space-y-3">
        <div>
          <label htmlFor={`carrier-${orderId}`} className="block text-xs font-medium text-[#464b44]">
            Courier / Shipping partner
          </label>
          <input
            id={`carrier-${orderId}`}
            type="text"
            value={carrier}
            onChange={(e) => setCarrier(e.target.value)}
            disabled={archived || isPending}
            maxLength={80}
            placeholder="e.g. Delhivery, Blue Dart, DTDC, India Post"
            className={INPUT_CLASS}
          />
        </div>

        <div>
          <label htmlFor={`tracking-number-${orderId}`} className="block text-xs font-medium text-[#464b44]">
            Tracking number / AWB
          </label>
          <input
            id={`tracking-number-${orderId}`}
            type="text"
            value={trackingNumber}
            onChange={(e) => setTrackingNumber(e.target.value)}
            disabled={archived || isPending}
            maxLength={80}
            placeholder="e.g. 123456789012"
            className={`${INPUT_CLASS} font-mono-num`}
          />
        </div>

        <div>
          <label htmlFor={`tracking-url-${orderId}`} className="block text-xs font-medium text-[#464b44]">
            Tracking link (HTTPS)
          </label>
          <input
            id={`tracking-url-${orderId}`}
            type="url"
            value={trackingUrl}
            onChange={(e) => setTrackingUrl(e.target.value)}
            disabled={archived || isPending}
            maxLength={2048}
            placeholder="https://www.delhivery.com/track/package/..."
            className={INPUT_CLASS}
          />
        </div>

        <div>
          <label htmlFor={`eta-${orderId}`} className="block text-xs font-medium text-[#464b44]">
            Estimated delivery
          </label>
          <input
            id={`eta-${orderId}`}
            type="text"
            value={estimatedDelivery}
            onChange={(e) => setEstimatedDelivery(e.target.value)}
            disabled={archived || isPending}
            maxLength={80}
            placeholder="e.g. 3–5 business days or 5 Jan 2027"
            className={INPUT_CLASS}
          />
        </div>

        <div>
          <label htmlFor={`shipping-notes-${orderId}`} className="block text-xs font-medium text-[#464b44]">
            Customer dispatch note
          </label>
          <textarea
            id={`shipping-notes-${orderId}`}
            rows={2}
            value={shippingNotes}
            onChange={(e) => setShippingNotes(e.target.value)}
            disabled={archived || isPending}
            maxLength={500}
            placeholder="Optional message visible to the customer (e.g. packed in 2 boxes)"
            className={INPUT_CLASS}
          />
        </div>

        {!archived && currentStatus !== 'shipped' && currentStatus !== 'delivered' && currentStatus !== 'cancelled' && (
          <label className="flex cursor-pointer items-center gap-2 pt-1 text-xs font-medium text-[#2c312b]">
            <input
              type="checkbox"
              checked={markAsShipped}
              onChange={(e) => setMarkAsShipped(e.target.checked)}
              disabled={isPending}
              className="h-4 w-4 accent-[#1c4532]"
            />
            Also mark order status as Shipped
          </label>
        )}

        {message && (
          <p
            role={message.type === 'error' ? 'alert' : 'status'}
            className={`rounded-lg px-3 py-2 text-xs font-medium ${
              message.type === 'error'
                ? 'border border-red-200 bg-red-50 text-red-700'
                : 'border border-emerald-200 bg-emerald-50 text-emerald-800'
            }`}
          >
            {message.text}
          </p>
        )}

        {!archived && (
          <button
            type="submit"
            disabled={isPending}
            className="min-h-10 w-full cursor-pointer rounded-lg bg-[#1c4532] px-4 py-2 text-sm font-semibold text-white hover:bg-[#153526] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isPending ? 'Saving shipping details…' : 'Save shipping details'}
          </button>
        )}
      </form>
    </section>
  );
}

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeZone: 'Asia/Kolkata',
  }).format(date);
}
