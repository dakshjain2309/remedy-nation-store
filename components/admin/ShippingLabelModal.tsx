'use client';

import { useEffect } from 'react';
import { formatPrice } from '@/lib/utils';
import { useErpStore } from '@/lib/store/erp-store';

export interface ShippingLabelData {
  order_number: string;
  created_at: string;
  payment_option_label: string;
  payment_status: string;
  total: number;
  customer_name: string;
  customer_phone: string;
  address_line1: string;
  address_line2?: string | null;
  city: string;
  state: string;
  postal_code: string;
  country?: string;
  items?: Array<{
    name: string;
    quantity: number;
  }>;
}

export default function ShippingLabelModal({
  label,
  onClose,
}: {
  label: ShippingLabelData;
  onClose: () => void;
}) {
  const settings = useErpStore((s) => s.settings);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const isCod =
    label.payment_option_label.toLowerCase().includes('cod') ||
    label.payment_option_label.toLowerCase().includes('cash on delivery');
  const totalUnits = (label.items ?? []).reduce((sum, item) => sum + item.quantity, 0);
  const formattedDate = new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeZone: 'Asia/Kolkata',
  }).format(new Date(label.created_at));

  const senderAddress = [
    settings.address_line1,
    settings.address_line2,
    [settings.city, settings.state, settings.pin_code].filter(Boolean).join(', '),
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 print:static print:bg-white print:p-0"
      role="dialog"
      aria-modal="true"
      aria-label={`Shipping label for order ${label.order_number}`}
    >
      <div className="w-full max-w-xl rounded-xl border border-[#e5e5e0] bg-white shadow-xl print:max-w-none print:rounded-none print:border-0 print:shadow-none">
        <div className="flex items-center justify-between border-b border-[#e5e5e0] px-5 py-3.5 print:hidden">
          <div>
            <h2 className="text-[15px] font-semibold text-[#171916]">
              Shipping label
            </h2>
            <p className="font-mono-num text-[12px] text-[#5c615a]">
              Order {label.order_number}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="min-h-9 cursor-pointer rounded-lg bg-[#1c4532] px-4 py-1.5 text-[13px] font-semibold text-white hover:bg-[#153526]"
            >
              Print label
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-9 cursor-pointer rounded-lg border border-[#e5e5e0] px-3 py-1.5 text-[13px] font-medium text-[#171916] hover:bg-[#f6f6f4]"
            >
              Close
            </button>
          </div>
        </div>

        {/* Printable 4x6-style shipping label */}
        <div className="p-6 print:p-2">
          <div className="border-2 border-[#171916] bg-white text-[#171916]">
            {/* Top Header */}
            <div className="flex items-start justify-between border-b-2 border-[#171916] px-4 py-3">
              <div>
                <p className="text-[18px] font-bold tracking-tight">
                  {settings.business_name || 'Remedy Nation'}
                </p>
                {settings.legal_name && (
                  <p className="text-[11px] font-medium text-[#464b44]">
                    {settings.legal_name}
                  </p>
                )}
              </div>
              <div className="text-right">
                <p className="text-[12px] font-bold uppercase tracking-wide">
                  {isCod && label.payment_status !== 'paid' ? 'Cash on Delivery' : 'Prepaid'}
                </p>
                <p className="font-mono-num mt-0.5 text-[15px] font-bold">
                  {formatPrice(Number(label.total))}
                </p>
              </div>
            </div>

            {/* Deliver To Block */}
            <div className="border-b-2 border-[#171916] px-4 py-5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#464b44]">
                Deliver To
              </p>
              <p className="mt-1.5 text-[20px] font-bold leading-tight">
                {label.customer_name}
              </p>
              <div className="mt-2 space-y-0.5 text-[14px] leading-snug">
                <p>{label.address_line1}</p>
                {label.address_line2 && <p>{label.address_line2}</p>}
                <p className="font-semibold">
                  {[label.city, label.state].filter(Boolean).join(', ')}
                  {label.postal_code ? ` – ${label.postal_code}` : ''}
                </p>
                <p>{label.country || 'India'}</p>
              </div>
              <p className="font-mono-num mt-3 border-t border-dashed border-[#c7c9c2] pt-2.5 text-[15px] font-bold">
                Mobile: {label.customer_phone || 'Not provided'}
              </p>
            </div>

            {/* Order Meta Row */}
            <div className="grid grid-cols-3 divide-x-2 divide-[#171916] border-b-2 border-[#171916] text-[12px]">
              <div className="px-3 py-2.5">
                <p className="text-[10px] font-semibold uppercase text-[#464b44]">Order No.</p>
                <p className="font-mono-num mt-0.5 font-bold break-all">{label.order_number}</p>
              </div>
              <div className="px-3 py-2.5">
                <p className="text-[10px] font-semibold uppercase text-[#464b44]">Order Date</p>
                <p className="font-mono-num mt-0.5 font-semibold">{formattedDate}</p>
              </div>
              <div className="px-3 py-2.5">
                <p className="text-[10px] font-semibold uppercase text-[#464b44]">Payment</p>
                <p className="mt-0.5 font-semibold">{label.payment_option_label}</p>
              </div>
            </div>

            {/* Items Summary */}
            {label.items && label.items.length > 0 && (
              <div className="border-b-2 border-[#171916] px-4 py-2.5 text-[12px]">
                <div className="flex items-center justify-between">
                  <p className="text-[10px] font-semibold uppercase text-[#464b44]">Contents</p>
                  <p className="font-mono-num text-[11px] font-semibold">
                    {totalUnits} {totalUnits === 1 ? 'unit' : 'units'}
                  </p>
                </div>
                <ul className="mt-1 space-y-0.5">
                  {label.items.slice(0, 6).map((item, idx) => (
                    <li key={`${item.name}-${idx}`} className="flex justify-between gap-2">
                      <span className="truncate">{item.name}</span>
                      <span className="font-mono-num shrink-0 font-semibold">×{item.quantity}</span>
                    </li>
                  ))}
                  {label.items.length > 6 && (
                    <li className="text-[#464b44]">+ {label.items.length - 6} more item(s)</li>
                  )}
                </ul>
              </div>
            )}

            {/* Sender Footer */}
            <div className="px-4 py-3 text-[11px] leading-snug text-[#464b44]">
              <p className="font-semibold uppercase text-[#171916]">From (Return if undelivered)</p>
              <p className="mt-0.5 font-medium text-[#171916]">
                {settings.legal_name || settings.business_name || 'Remedy Nation'}
              </p>
              {senderAddress && <p>{senderAddress}</p>}
              <p className="font-mono-num mt-0.5">
                Ph: {settings.phone || '9069315737'}
                {settings.email ? ` · ${settings.email}` : ''}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
