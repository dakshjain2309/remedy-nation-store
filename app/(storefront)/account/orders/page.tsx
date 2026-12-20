'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { formatPrice } from '@/lib/utils';

type AccountOrder = {
  id: string;
  order_number: string;
  status: string;
  payment_status: string;
  payment_method: string;
  total: number;
  created_at: string;
  items: Array<{ quantity: number }>;
};

export default function AccountOrdersPage() {
  const [orders, setOrders] = useState<AccountOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    void fetch('/api/account/orders', { cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        const result: unknown = await response.json();
        if (!response.ok) {
          throw new Error(response.status === 401
            ? 'Sign in to view orders placed with your account.'
            : 'Your order history is unavailable.');
        }
        if (typeof result !== 'object' || result === null || !('orders' in result) ||
            !Array.isArray(result.orders)) {
          throw new Error('Your order history is unavailable.');
        }
        setOrders(result.orders as AccountOrder[]);
      })
      .catch((caught: unknown) => {
        if (!controller.signal.aborted) {
          setError(caught instanceof Error ? caught.message : 'Your order history is unavailable.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  return (
    <main className="max-w-4xl mx-auto px-4 py-8">
      <div className="mb-6">
        <Link href="/account" className="text-sm text-gray-500 hover:text-gray-700">
          &larr; Back to Account
        </Link>
        <h1 className="text-2xl font-semibold text-gray-900 mt-2">My Orders</h1>
      </div>

      {loading ? (
        <p className="text-gray-500">Loading orders...</p>
      ) : error ? (
        <div className="rounded-lg border border-gray-200 p-6 text-center">
          <p role="alert" className="text-sm text-gray-600">{error}</p>
          <Link href="/login" className="mt-4 inline-block text-sm text-blue-600 hover:underline">
            Sign in
          </Link>
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-lg border border-gray-200 p-12 text-center">
          <p className="text-gray-500 mb-4">You have no orders associated with this account yet.</p>
          <Link
            href="/products"
            className="inline-block px-4 py-2 bg-black text-white text-sm rounded-lg hover:bg-gray-800"
          >
            Browse Products
          </Link>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-gray-200">
          <table className="w-full bg-white">
            <thead>
              <tr className="text-left text-sm text-gray-500 border-b border-gray-100">
                <th className="px-4 py-3 font-medium">Order</th>
                <th className="px-4 py-3 font-medium">Date</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Payment</th>
                <th className="px-4 py-3 font-medium text-right">Items</th>
                <th className="px-4 py-3 font-medium text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => (
                <tr key={order.id} className="border-b border-gray-50 hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <Link
                      href={`/checkout/success?orderId=${encodeURIComponent(order.id)}`}
                      className="text-sm font-medium text-blue-600 hover:underline"
                    >
                      {order.order_number}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-600">
                    {new Date(order.created_at).toLocaleDateString('en-IN')}
                  </td>
                  <td className="px-4 py-3 text-sm capitalize">{order.status}</td>
                  <td className="px-4 py-3 text-sm capitalize">
                    {order.payment_method} · {order.payment_status}
                  </td>
                  <td className="px-4 py-3 text-sm text-gray-600 text-right">
                    {order.items.reduce((sum, item) => sum + item.quantity, 0)}
                  </td>
                  <td className="px-4 py-3 text-sm font-medium text-right">{formatPrice(order.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
