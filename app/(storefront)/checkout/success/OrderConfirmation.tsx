'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { formatPrice } from '@/lib/utils';
import { UUID_PATTERN } from '@/lib/checkout/policy';

type Confirmation = {
  id: string;
  order_number: string;
  status: string;
  payment_status: string;
  payment_method: string;
  subtotal: number;
  shipping_cost: number;
  cod_fee: number;
  tax: number;
  total: number;
  created_at: string;
  items: Array<{
    id: string;
    product_name: string;
    variant_name: string | null;
    quantity: number;
    unit_price: number;
    total_price: number;
  }>;
  shipping_address: {
    full_name: string;
    address_line1: string;
    city: string;
    state: string;
    postal_code: string;
    country: string;
    phone: string | null;
  } | null;
};

export default function OrderConfirmation({ orderId }: { orderId: string | null }) {
  const [order, setOrder] = useState<Confirmation | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const validOrderId = Boolean(orderId && UUID_PATTERN.test(orderId));

  useEffect(() => {
    if (!validOrderId || !orderId) return;

    let active = true;
    let attempts = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const loadOrder = async () => {
      try {
        const response = await fetch(`/api/orders/${encodeURIComponent(orderId)}`, {
          cache: 'no-store',
        });
        const result: unknown = await response.json();
        if (!response.ok || typeof result !== 'object' || result === null) {
          throw new Error('Order details are unavailable. Sign in or use the browser that placed the order.');
        }
        if (!active) return;
        const currentOrder = result as Confirmation;
        setOrder(currentOrder);
        setLoading(false);
        if (currentOrder.payment_method === 'razorpay' &&
            currentOrder.payment_status === 'pending' && attempts < 12) {
          attempts += 1;
          timer = setTimeout(loadOrder, 5000);
        }
      } catch (caught) {
        if (!active) return;
        setError(caught instanceof Error ? caught.message : 'Order details are unavailable.');
        setLoading(false);
      }
    };

    void loadOrder();
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [orderId, validOrderId]);

  return (
    <main className="max-w-2xl mx-auto px-4 py-12">
      {!validOrderId ? (
        <div className="text-center">
          <h1 className="text-xl font-semibold mb-3">Order status unavailable</h1>
          <p role="alert" className="text-sm text-gray-600 mb-6">No valid order was provided.</p>
          <Link href="/products" className="text-blue-600 hover:underline">Continue shopping</Link>
        </div>
      ) : loading ? (
        <p className="text-center text-gray-500">Loading order details...</p>
      ) : error ? (
        <div className="text-center">
          <h1 className="text-xl font-semibold mb-3">Order status unavailable</h1>
          <p role="alert" className="text-sm text-gray-600 mb-6">{error}</p>
          <Link href="/account/orders" className="text-blue-600 hover:underline">View your orders</Link>
        </div>
      ) : order ? (
        <>
          <div className="text-center mb-8">
            <h1 className="text-2xl font-semibold mb-2">
              {order.payment_method === 'cod' || order.payment_status === 'paid'
                ? 'Order received'
                : 'Payment verification pending'}
            </h1>
            <p className="text-gray-600">
              {order.payment_method === 'cod'
                ? 'Your order is confirmed. Payment is due on delivery.'
                : order.payment_status === 'paid'
                  ? 'Your online payment has been verified.'
                  : 'We are waiting for verified payment confirmation. Do not retry if your payment is still processing.'}
            </p>
            <p className="mt-3 text-sm">Order number: <strong>{order.order_number}</strong></p>
          </div>

          <section className="rounded-lg border border-gray-200 p-4 mb-4">
            <h2 className="font-medium mb-3">Items</h2>
            <div className="space-y-2">
              {order.items.map((item) => (
                <div key={item.id} className="flex justify-between gap-4 text-sm">
                  <span>{item.product_name}{item.variant_name ? ` - ${item.variant_name}` : ''} × {item.quantity}</span>
                  <span>{formatPrice(item.total_price)}</span>
                </div>
              ))}
            </div>
          </section>

          {order.shipping_address && (
            <section className="rounded-lg border border-gray-200 p-4 mb-4">
              <h2 className="font-medium mb-2">Delivery address</h2>
              <p className="text-sm text-gray-600">
                {order.shipping_address.full_name}<br />
                {order.shipping_address.address_line1}<br />
                {order.shipping_address.city}, {order.shipping_address.state} {order.shipping_address.postal_code}<br />
                {order.shipping_address.country}
                {order.shipping_address.phone ? <><br />{order.shipping_address.phone}</> : null}
              </p>
            </section>
          )}

          <section className="rounded-lg border border-gray-200 p-4">
            <h2 className="font-medium mb-3">Order summary</h2>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between"><span>Subtotal</span><span>{formatPrice(order.subtotal)}</span></div>
              <div className="flex justify-between"><span>Shipping</span><span>{order.shipping_cost === 0 ? 'Free' : formatPrice(order.shipping_cost)}</span></div>
              {order.cod_fee > 0 && <div className="flex justify-between"><span>COD fee</span><span>{formatPrice(order.cod_fee)}</span></div>}
              <div className="flex justify-between"><span>Payment</span><span className="capitalize">{order.payment_method}</span></div>
              <div className="flex justify-between"><span>Payment status</span><span className="capitalize">{order.payment_status}</span></div>
              <div className="flex justify-between border-t pt-3 font-semibold text-base">
                <span>Total</span><span>{formatPrice(order.total)}</span>
              </div>
            </div>
          </section>
          <div className="mt-6 flex justify-center gap-5 text-sm">
            <Link href="/account/orders" className="text-blue-600 hover:underline">My orders</Link>
            <Link href="/products" className="text-blue-600 hover:underline">Continue shopping</Link>
          </div>
        </>
      ) : null}
    </main>
  );
}
