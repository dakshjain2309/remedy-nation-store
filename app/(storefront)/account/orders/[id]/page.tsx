'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { formatPrice } from '@/lib/utils';
import {
  hasOrderShippingInfo,
  isSafeHttpsTrackingUrl,
  type OrderShippingInfo,
} from '@/lib/orders/shipping-info';

type OrderDetailItem = {
  id: string;
  product_id: string | null;
  product_name: string;
  variant_name: string | null;
  quantity: number;
  unit_price: number;
  total_price: number;
};

type ShippingAddress = {
  full_name: string;
  address_line1: string;
  address_line2: string | null;
  city: string;
  state: string | null;
  postal_code: string;
  country: string;
  phone: string | null;
};

type OrderDetail = {
  id: string;
  order_number: string;
  status: string;
  payment_status: string;
  payment_method: string;
  subtotal: number;
  shipping_cost: number;
  tax: number;
  total: number;
  created_at: string;
  shipping_address: ShippingAddress | null;
  shipping_info?: OrderShippingInfo | null;
  items: OrderDetailItem[];
};

export default function AccountOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const orderId = params?.id ?? '';
  const [loading, setLoading] = useState(true);
  const [signedIn, setSignedIn] = useState(true);
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!orderId) return;
    let active = true;

    fetch(`/api/account/orders/${encodeURIComponent(orderId)}`, { cache: 'no-store' })
      .then(async (response) => {
        if (!active) return;
        if (response.status === 401) {
          setSignedIn(false);
          return;
        }
        const payload = (await response.json()) as { order?: OrderDetail; error?: string };
        if (!response.ok || !payload.order) {
          throw new Error(payload.error || 'Order not found.');
        }
        setOrder(payload.order);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load order details.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [orderId]);

  if (loading) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-12">
        <p className="text-sm text-[#5c615a]">Loading order details…</p>
      </main>
    );
  }

  if (!signedIn) {
    return (
      <main className="mx-auto max-w-lg px-4 py-14 text-center">
        <h1 className="text-2xl font-semibold text-[#171916]">Sign in to view this order</h1>
        <Link
          href={`/login?redirect=${encodeURIComponent(`/account/orders/${orderId}`)}`}
          className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-[#1c4532] px-6 text-sm font-semibold text-white hover:bg-[#153526]"
        >
          Sign In
        </Link>
      </main>
    );
  }

  if (error || !order) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-12">
        <Link href="/account/orders" className="text-sm text-[#5c615a] hover:text-[#171916]">
          &larr; Back to My Orders
        </Link>
        <p
          role="alert"
          className="mt-4 rounded-lg border border-[#b91c1c]/25 bg-[#fef2f2] px-4 py-3 text-sm text-[#b91c1c]"
        >
          {error || 'Order not found.'}
        </p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-4xl px-4 py-8">
      <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link href="/account/orders" className="text-sm text-[#5c615a] hover:text-[#171916]">
          &larr; Back to My Orders
        </Link>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex min-h-9 items-center rounded-lg border border-[#e5e5e0] bg-white px-4 text-sm font-medium text-[#171916] hover:bg-[#f6f6f4] cursor-pointer"
        >
          Print Order Summary
        </button>
      </div>

      <section className="overflow-hidden rounded-xl border border-[#e5e5e0] bg-white">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#e5e5e0] px-6 py-5">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-[#5c615a]">Order Number</p>
            <h1 className="font-mono-num mt-1 text-2xl font-semibold text-[#171916]">
              {order.order_number}
            </h1>
            <p className="mt-1 text-sm text-[#5c615a]">
              Placed on{' '}
              {new Date(order.created_at).toLocaleDateString('en-IN', {
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })}
            </p>
          </div>
          <div className="flex flex-col items-end gap-1.5 text-sm">
            <span className="rounded border border-[#1c4532]/20 bg-[#edf3ef] px-2.5 py-0.5 font-medium capitalize text-[#1c4532]">
              {order.status}
            </span>
            <p className="text-xs uppercase text-[#5c615a]">
              Payment: {order.payment_method} · {order.payment_status}
            </p>
          </div>
        </div>

        <div className="px-6 py-5">
          <h2 className="text-sm font-semibold text-[#171916]">Ordered Material</h2>
          <div className="mt-3 overflow-x-auto rounded-lg border border-[#e5e5e0]">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead>
                <tr className="border-b border-[#e5e5e0] bg-[#f6f6f4] text-xs font-medium text-[#5c615a]">
                  <th className="px-4 py-2.5">Item</th>
                  <th className="px-4 py-2.5 text-right">Qty</th>
                  <th className="px-4 py-2.5 text-right">Unit Price</th>
                  <th className="px-4 py-2.5 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e5e0]">
                {order.items.map((item) => (
                  <tr key={item.id}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-[#171916]">{item.product_name}</p>
                      {item.variant_name && (
                        <p className="text-xs text-[#5c615a]">Variant: {item.variant_name}</p>
                      )}
                    </td>
                    <td className="font-mono-num px-4 py-3 text-right text-[#171916]">
                      {item.quantity}
                    </td>
                    <td className="font-mono-num px-4 py-3 text-right text-[#5c615a]">
                      {formatPrice(item.unit_price)}
                    </td>
                    <td className="font-mono-num px-4 py-3 text-right font-semibold text-[#171916]">
                      {formatPrice(item.total_price)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <section className="mt-6 rounded-xl border border-[#e5e1d6] bg-[#faf8f4] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#1c4532]">Shipment &amp; Tracking</h3>
              {order.shipping_info?.shipped_at && hasOrderShippingInfo(order.shipping_info) && (
                <span className="text-xs text-[#5c615a]">
                  Updated{' '}
                  {new Date(order.shipping_info.shipped_at).toLocaleDateString('en-IN', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })}
                </span>
              )}
            </div>

            {hasOrderShippingInfo(order.shipping_info) && order.shipping_info ? (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {order.shipping_info.carrier && (
                  <div>
                    <p className="text-[11px] font-medium uppercase tracking-wide text-[#5c615a]">
                      Courier / Partner
                    </p>
                    <p className="mt-0.5 text-sm font-medium text-[#171916]">
                      {order.shipping_info.carrier}
                    </p>
                  </div>
                )}
                {order.shipping_info.tracking_number && (
                  <div>
                    <p className="text-[11px] font-medium uppercase tracking-wide text-[#5c615a]">
                      Tracking Number / AWB
                    </p>
                    <p className="font-mono-num mt-0.5 text-sm font-semibold text-[#171916]">
                      {order.shipping_info.tracking_number}
                    </p>
                  </div>
                )}
                {order.shipping_info.estimated_delivery && (
                  <div>
                    <p className="text-[11px] font-medium uppercase tracking-wide text-[#5c615a]">
                      Estimated Delivery
                    </p>
                    <p className="mt-0.5 text-sm font-medium text-[#171916]">
                      {order.shipping_info.estimated_delivery}
                    </p>
                  </div>
                )}
                {order.shipping_info.shipping_notes && (
                  <div className="sm:col-span-2">
                    <p className="text-[11px] font-medium uppercase tracking-wide text-[#5c615a]">
                      Dispatch Note
                    </p>
                    <p className="mt-0.5 whitespace-pre-line text-sm text-[#464b44]">
                      {order.shipping_info.shipping_notes}
                    </p>
                  </div>
                )}
                {order.shipping_info.tracking_url &&
                  isSafeHttpsTrackingUrl(order.shipping_info.tracking_url) && (
                    <div className="pt-1 sm:col-span-2">
                      <a
                        href={order.shipping_info.tracking_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-10 items-center rounded-lg bg-[#1c4532] px-4 py-2 text-sm font-semibold text-white hover:bg-[#153526]"
                      >
                        Track Shipment &#8599;
                      </a>
                    </div>
                  )}
              </div>
            ) : (
              <p className="mt-2 text-sm text-[#5c615a]">
                Shipping details will appear here once your order is dispatched.
              </p>
            )}
          </section>

          <div className="mt-6 grid gap-6 md:grid-cols-2">
            <div>
              <h3 className="text-sm font-semibold text-[#171916]">Delivery Address</h3>
              {order.shipping_address ? (
                <div className="mt-2 rounded-lg border border-[#e5e5e0] bg-[#f6f6f4]/60 p-4 text-sm leading-6 text-[#171916]">
                  <p className="font-medium">{order.shipping_address.full_name}</p>
                  <p>{order.shipping_address.address_line1}</p>
                  {order.shipping_address.address_line2 && <p>{order.shipping_address.address_line2}</p>}
                  <p>
                    {order.shipping_address.city}
                    {order.shipping_address.state ? `, ${order.shipping_address.state}` : ''}{' '}
                    {order.shipping_address.postal_code}
                  </p>
                  <p>{order.shipping_address.country}</p>
                  {order.shipping_address.phone && (
                    <p className="font-mono-num mt-1 text-xs text-[#5c615a]">
                      Phone: {order.shipping_address.phone}
                    </p>
                  )}
                </div>
              ) : (
                <p className="mt-2 text-sm text-[#5c615a]">No shipping address recorded for this order.</p>
              )}
            </div>

            <div>
              <h3 className="text-sm font-semibold text-[#171916]">Payment Summary</h3>
              <dl className="mt-2 space-y-2 rounded-lg border border-[#e5e5e0] bg-[#f6f6f4]/60 p-4 text-sm">
                <div className="flex justify-between">
                  <dt className="text-[#5c615a]">Subtotal</dt>
                  <dd className="font-mono-num text-[#171916]">{formatPrice(order.subtotal)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#5c615a]">Shipping / Fee</dt>
                  <dd className="font-mono-num text-[#171916]">{formatPrice(order.shipping_cost)}</dd>
                </div>
                {order.tax > 0 && (
                  <div className="flex justify-between">
                    <dt className="text-[#5c615a]">Tax</dt>
                    <dd className="font-mono-num text-[#171916]">{formatPrice(order.tax)}</dd>
                  </div>
                )}
                <div className="flex justify-between border-t border-[#e5e5e0] pt-2 text-base font-semibold">
                  <dt className="text-[#171916]">Total</dt>
                  <dd className="font-mono-num text-[#171916]">{formatPrice(order.total)}</dd>
                </div>
              </dl>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
