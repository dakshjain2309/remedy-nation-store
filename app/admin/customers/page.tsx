'use client';

import { useState, useEffect } from 'react';
import { useDemoOrdersStore } from '@/lib/store/demo-orders';
import { formatPrice } from '@/lib/utils';

interface Customer {
  id: string;
  name: string;
  email: string;
  orders_count: number;
  total_spent: number;
  created_at: string;
}

export default function DashboardCustomersPage() {
  const [mounted, setMounted] = useState(false);
  const orders = useDemoOrdersStore((state) => state.orders);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => setMounted(true));
    return () => window.cancelAnimationFrame(id);
  }, []);

  const customersMap = new Map<string, Customer>();
  orders.forEach((order) => {
    const existing = customersMap.get(order.customer_email);
    if (existing) {
      existing.orders_count += 1;
      existing.total_spent += order.total;
    } else {
      customersMap.set(order.customer_email, {
        id: order.customer_email,
        name: order.customer_name,
        email: order.customer_email,
        orders_count: 1,
        total_spent: order.total,
        created_at: order.created_at,
      });
    }
  });

  const customers = Array.from(customersMap.values()).sort(
    (a, b) => b.orders_count - a.orders_count
  );

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="border-b border-[#e5e5e0] pb-6 dark:border-[#2a2f2c]">
        <h1 className="text-2xl font-semibold tracking-tight text-[#171916] dark:text-[#f1f2ee]">
          Customers
        </h1>
        <p className="mt-1.5 text-[13px] text-[#5c615a] dark:text-[#9aa097]">
          <span className="font-mono-num">{mounted ? customers.length : 0}</span>{' '}
          {customers.length === 1 ? 'customer' : 'customers'} derived from order history
        </p>
      </div>

      <div className="mt-6 overflow-hidden rounded-xl border border-[#e5e5e0] bg-white dark:border-[#2a2f2c] dark:bg-[#181b19]">
        {!mounted ? (
          <div className="px-6 py-12 text-center text-[14px] text-[#5c615a] dark:text-[#9aa097]">
            Loading customers...
          </div>
        ) : customers.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <h2 className="text-[16px] font-semibold text-[#171916] dark:text-[#f1f2ee]">
              No customers yet
            </h2>
            <p className="mt-1.5 text-[14px] text-[#5c615a] dark:text-[#9aa097]">
              Customers appear here automatically once orders are placed through checkout.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#e5e5e0] text-[12px] font-medium text-[#5c615a] dark:border-[#2a2f2c] dark:text-[#9aa097]">
                  <th className="px-6 py-3">Customer</th>
                  <th className="px-6 py-3">Email</th>
                  <th className="px-6 py-3 text-right">Orders</th>
                  <th className="px-6 py-3 text-right">Total spent</th>
                  <th className="px-6 py-3">First order</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e5e0] text-[14px] dark:divide-[#2a2f2c]">
                {customers.map((customer) => (
                  <tr
                    key={customer.id}
                    className="h-14 transition-colors hover:bg-[#f6f6f4] dark:hover:bg-[#212522]"
                  >
                    <td className="px-6 py-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#edf3ef] text-[12px] font-semibold text-[#1c4532] dark:bg-[#1d2b24] dark:text-[#7bc49f]">
                          {customer.name?.charAt(0).toUpperCase() || '?'}
                        </div>
                        <span className="font-medium text-[#171916] dark:text-[#f1f2ee]">
                          {customer.name || 'Unknown'}
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-3 text-[13px] text-[#5c615a] dark:text-[#9aa097]">
                      {customer.email}
                    </td>
                    <td className="px-6 py-3 text-right font-mono-num text-[13px] font-medium text-[#171916] dark:text-[#f1f2ee]">
                      {customer.orders_count}
                    </td>
                    <td className="px-6 py-3 text-right font-mono-num text-[13px] font-semibold text-[#171916] dark:text-[#f1f2ee]">
                      {formatPrice(customer.total_spent)}
                    </td>
                    <td className="px-6 py-3 font-mono-num text-[13px] text-[#5c615a] dark:text-[#9aa097]">
                      {new Date(customer.created_at).toLocaleDateString('en-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </main>
  );
}
