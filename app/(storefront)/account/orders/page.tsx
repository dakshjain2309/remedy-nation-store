'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { formatPrice } from '@/lib/utils';

type OrderItem = {
  id: string;
  product_id: string | null;
  product_name: string;
  variant_name: string | null;
  quantity: number;
  unit_price: number;
  total_price: number;
};

type AccountOrder = {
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
  item_count: number;
  items: OrderItem[];
};

export default function AccountOrdersPage() {
  const [loading, setLoading] = useState(true);
  const [signedIn, setSignedIn] = useState(true);
  const [orders, setOrders] = useState<AccountOrder[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;

    fetch('/api/account/orders', { cache: 'no-store' })
      .then(async (response) => {
        if (!active) return;
        if (response.status === 401) {
          setSignedIn(false);
          return;
        }
        const payload = (await response.json()) as { orders?: AccountOrder[]; error?: string };
        if (!response.ok) {
          throw new Error(payload.error || 'Unable to load your orders.');
        }
        setOrders(Array.isArray(payload.orders) ? payload.orders : []);
      })
      .catch((err: unknown) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load your orders.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <main className="mx-auto max-w-5xl px-4 py-12">
        <p className="text-sm text-[#5c615a]">Loading your orders…</p>
      </main>
    );
  }

  if (!signedIn) {
    return (
      <main className="mx-auto max-w-lg px-4 py-14 text-center">
        <h1 className="text-2xl font-semibold text-[#171916]">Sign in to view your orders</h1>
        <p className="mt-2 text-sm text-[#5c615a]">
          Access your full order history and details of every ordered item.
        </p>
        <Link
          href="/login?redirect=/account/orders"
          className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-[#1c4532] px-6 text-sm font-semibold text-white hover:bg-[#153526]"
        >
          Sign In
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <div className="mb-6">
        <Link href="/account" className="text-sm text-[#5c615a] hover:text-[#171916]">
          &larr; Back to Account
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-[#171916]">My Orders</h1>
        <p className="mt-1 text-sm text-[#5c615a]">
          Click any order to see full details of ordered materials, pricing, and delivery address.
        </p>
      </div>

      {error && (
        <p
          role="alert"
          className="mb-5 rounded-lg border border-[#b91c1c]/25 bg-[#fef2f2] px-4 py-3 text-sm text-[#b91c1c]"
        >
          {error}
        </p>
      )}

      <div className="overflow-hidden rounded-xl border border-[#e5e5e0] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left">
            <thead>
              <tr className="border-b border-[#e5e5e0] bg-[#f6f6f4] text-xs font-medium text-[#5c615a]">
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Ordered Material</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e5e5e0]">
              {orders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center">
                    <p className="mb-4 text-sm text-[#5c615a]">You haven&apos;t placed any orders yet.</p>
                    <Link
                      href="/products"
                      className="inline-flex min-h-10 items-center rounded-lg bg-[#1c4532] px-5 text-sm font-semibold text-white hover:bg-[#153526]"
                    >
                      Browse Products
                    </Link>
                  </td>
                </tr>
              ) : (
                orders.map((order) => (
                  <tr key={order.id} className="align-top hover:bg-[#f6f6f4]/50">
                    <td className="px-4 py-3.5">
                      <Link
                        href={`/account/orders/${order.id}`}
                        className="font-mono-num text-sm font-semibold text-[#1c4532] hover:underline"
                      >
                        {order.order_number}
                      </Link>
                      <p className="mt-0.5 text-[11px] uppercase text-[#5c615a]">
                        {order.payment_method} · {order.payment_status}
                      </p>
                    </td>
                    <td className="max-w-xs px-4 py-3.5 text-sm text-[#171916]">
                      {order.items.length > 0 ? (
                        <ul className="space-y-0.5">
                          {order.items.slice(0, 3).map((item) => (
                            <li key={item.id} className="truncate">
                              {item.product_name}
                              {item.variant_name ? ` (${item.variant_name})` : ''}{' '}
                              <span className="font-mono-num text-xs text-[#5c615a]">× {item.quantity}</span>
                            </li>
                          ))}
                          {order.items.length > 3 && (
                            <li className="text-xs text-[#5c615a]">
                              +{order.items.length - 3} more item(s)
                            </li>
                          )}
                        </ul>
                      ) : (
                        <span className="text-[#5c615a]">{order.item_count} item(s)</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-sm text-[#5c615a]">
                      {new Date(order.created_at).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={order.status} />
                    </td>
                    <td className="font-mono-num px-4 py-3.5 text-right text-sm font-semibold text-[#171916]">
                      {formatPrice(order.total)}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <Link
                        href={`/account/orders/${order.id}`}
                        className="text-sm font-medium text-[#1c4532] hover:underline"
                      >
                        View
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    pending: 'bg-amber-50 text-amber-800 border-amber-200',
    processing: 'bg-blue-50 text-blue-800 border-blue-200',
    shipped: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    delivered: 'bg-[#edf3ef] text-[#1c4532] border-[#1c4532]/20',
    cancelled: 'bg-red-50 text-red-700 border-red-200',
    refunded: 'bg-gray-100 text-gray-700 border-gray-200',
  };

  return (
    <span
      className={`inline-block rounded border px-2 py-0.5 text-xs font-medium capitalize ${
        styles[status] || 'border-gray-200 bg-gray-100 text-gray-700'
      }`}
    >
      {status}
    </span>
  );
}
