import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

type RecentOrderRow = {
  id: string;
  order_number: string;
  status: string;
  payment_status: string;
  total: number;
  created_at: string;
};

export default async function AdminDashboard() {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect('/login?redirect=/admin');
  }

  const { data: isAdmin, error: adminError } = await supabase.rpc('is_store_admin');

  if (adminError || isAdmin !== true) {
    redirect('/');
  }

  const [productsCountRes, activeProductsRes, lowStockRes, ordersCountRes, recentOrdersRes] =
    await Promise.all([
      supabase.from('products').select('id', { count: 'exact', head: true }),
      supabase.from('products').select('id', { count: 'exact', head: true }).eq('is_active', true),
      supabase.from('products').select('id', { count: 'exact', head: true }).lte('stock_quantity', 5),
      supabase.from('orders').select('id', { count: 'exact', head: true }).is('archived_at', null),
      supabase
        .from('orders')
        .select('id, order_number, status, payment_status, total, created_at')
        .is('archived_at', null)
        .order('created_at', { ascending: false })
        .limit(6),
    ]);

  const totalProducts = productsCountRes.count ?? 0;
  const activeProducts = activeProductsRes.count ?? 0;
  const lowStockCount = lowStockRes.count ?? 0;
  const totalOrders = ordersCountRes.count ?? 0;
  const recentOrders = (recentOrdersRes.data ?? []) as RecentOrderRow[];

  const workspaceCards = [
    {
      index: '01',
      title: 'Products',
      description: 'Manage pricing, stock levels, visibility, and featured placement across your catalog.',
      href: '/admin/products',
      action: 'Manage catalog',
    },
    {
      index: '02',
      title: 'Orders',
      description: 'Search customer orders, review shipping details, update fulfilment statuses, and archive cancelled orders.',
      href: '/admin/orders',
      action: 'Review orders',
    },
    {
      index: '03',
      title: 'Bulk Import / Export',
      description: 'Validate Excel spreadsheets before applying atomic updates while preserving untouched product fields.',
      href: '/admin/products/bulk',
      action: 'Open bulk tools',
    },
    {
      index: '04',
      title: 'Homepage Editor',
      description: 'Edit homepage banners, featured collections, header navigation, theme colors, and footer settings.',
      href: '/admin/content/homepage',
      action: 'Edit storefront',
    },
    {
      index: '05',
      title: 'Media Library',
      description: 'Upload and organize draft and published images used throughout the structured Homepage Editor.',
      href: '/admin/content/media',
      action: 'Open library',
    },
    {
      index: '06',
      title: 'Business Management (ERP & GST)',
      description: 'GST invoicing, purchases, inventory movements, double-entry accounting, reconciliation, and reports.',
      href: '/admin/business',
      action: 'Open ERP workspace',
    },
    {
      index: '07',
      title: 'Customers',
      description: 'Review registered customer details, contact records, and order activity.',
      href: '/admin/customers',
      action: 'View customers',
    },
    {
      index: '08',
      title: 'Shipping',
      description: 'Configure delivery methods, rates, and dispatch rules for storefront orders.',
      href: '/admin/shipping',
      action: 'Manage shipping',
    },
    {
      index: '09',
      title: 'Settings',
      description: 'Update store preferences and general operational configuration.',
      href: '/admin/settings',
      action: 'Open settings',
    },
  ];

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10">
      {/* Page header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#e5e5e0] pb-6 dark:border-[#2a2f2c]">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#171916] dark:text-[#f1f2ee] sm:text-[28px] [text-wrap:balance]">
            Store overview
          </h1>
          <p className="mt-1.5 text-[14px] text-[#5c615a] dark:text-[#9aa097]">
            Manage your Remedy Nation catalog, customer orders, and published storefront content.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link
            href="/admin/products/bulk"
            className="inline-flex min-h-10 items-center rounded-lg border border-[#e5e5e0] bg-white px-4 py-2 text-[13px] font-medium text-[#171916] transition-colors hover:bg-[#efefeb] dark:border-[#2a2f2c] dark:bg-[#181b19] dark:text-[#f1f2ee] dark:hover:bg-[#212522] whitespace-nowrap shrink-0"
          >
            Import Excel
          </Link>
          <Link
            href="/admin/content/homepage"
            className="inline-flex min-h-10 items-center rounded-lg border border-[#e5e5e0] bg-white px-4 py-2 text-[13px] font-medium text-[#171916] transition-colors hover:bg-[#efefeb] dark:border-[#2a2f2c] dark:bg-[#181b19] dark:text-[#f1f2ee] dark:hover:bg-[#212522] whitespace-nowrap shrink-0"
          >
            Edit homepage
          </Link>
        </div>
      </div>

      {/* Real KPI strip — single surface row divided by hairlines */}
      <section
        aria-label="Store metrics"
        className="mt-6 grid grid-cols-2 divide-x divide-y divide-[#e5e5e0] overflow-hidden rounded-xl border border-[#e5e5e0] bg-white dark:divide-[#2a2f2c] dark:border-[#2a2f2c] dark:bg-[#181b19] lg:grid-cols-4 lg:divide-y-0"
      >
        <MetricCell label="Total products" value={totalProducts.toLocaleString('en-IN')} meta={`${activeProducts} active`} />
        <MetricCell label="Active orders" value={totalOrders.toLocaleString('en-IN')} meta="Excluding archived" />
        <MetricCell
          label="Low stock items"
          value={lowStockCount.toLocaleString('en-IN')}
          meta="5 units or fewer"
          tone={lowStockCount > 0 ? 'warn' : 'neutral'}
        />
        <MetricCell label="Live catalog" value={activeProducts.toLocaleString('en-IN')} meta="Visible on storefront" />
      </section>

      {/* Workspace hub */}
      <section className="mt-10">
        <h2 className="text-[16px] font-semibold tracking-tight text-[#171916] dark:text-[#f1f2ee]">
          Management areas
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {workspaceCards.map((card) => (
            <Link
              key={card.href}
              href={card.href}
              className="group flex flex-col justify-between rounded-xl border border-[#e5e5e0] bg-white p-6 transition-colors hover:border-[#1c4532]/40 hover:bg-[#fafaf8] dark:border-[#2a2f2c] dark:bg-[#181b19] dark:hover:border-[#3d7a5c]/60 dark:hover:bg-[#1d211f] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1c4532]"
            >
              <div>
                <p className="font-mono-num text-[12px] font-medium text-[#5c615a] dark:text-[#9aa097]">
                  {card.index}
                </p>
                <h3 className="mt-2 text-[17px] font-semibold tracking-tight text-[#171916] dark:text-[#f1f2ee]">
                  {card.title}
                </h3>
                <p className="mt-2 text-[14px] leading-relaxed text-[#5c615a] dark:text-[#9aa097]">
                  {card.description}
                </p>
              </div>
              <span className="mt-5 inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#1c4532] dark:text-[#7bc49f]">
                <span>{card.action}</span>
                <svg
                  className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5 21 12m0 0-7.5 7.5M21 12H3" />
                </svg>
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Recent orders table */}
      <section className="mt-10 overflow-hidden rounded-xl border border-[#e5e5e0] bg-white dark:border-[#2a2f2c] dark:bg-[#181b19]">
        <div className="flex items-center justify-between gap-4 border-b border-[#e5e5e0] px-6 py-4 dark:border-[#2a2f2c]">
          <h2 className="text-[16px] font-semibold tracking-tight text-[#171916] dark:text-[#f1f2ee]">
            Recent orders
          </h2>
          <Link
            href="/admin/orders"
            className="text-[13px] font-semibold text-[#1c4532] hover:underline dark:text-[#7bc49f] whitespace-nowrap shrink-0"
          >
            View all orders
          </Link>
        </div>

        {recentOrders.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-[14px] text-[#5c615a] dark:text-[#9aa097]">
              No active orders yet. New storefront checkouts will appear here automatically.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#e5e5e0] text-[12px] font-medium text-[#5c615a] dark:border-[#2a2f2c] dark:text-[#9aa097]">
                  <th className="px-6 py-3">Order</th>
                  <th className="px-6 py-3">Date</th>
                  <th className="px-6 py-3">Fulfilment</th>
                  <th className="px-6 py-3">Payment</th>
                  <th className="px-6 py-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e5e0] text-[14px] dark:divide-[#2a2f2c]">
                {recentOrders.map((order) => (
                  <tr
                    key={order.id}
                    className="h-11 transition-colors hover:bg-[#f6f6f4] dark:hover:bg-[#212522]"
                  >
                    <td className="px-6 py-3">
                      <Link
                        href={`/admin/orders/${order.id}`}
                        className="font-mono-num text-[13px] font-semibold text-[#1c4532] hover:underline dark:text-[#7bc49f]"
                      >
                        {order.order_number}
                      </Link>
                    </td>
                    <td className="px-6 py-3 text-[13px] text-[#5c615a] dark:text-[#9aa097] font-mono-num">
                      {new Date(order.created_at).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </td>
                    <td className="px-6 py-3 text-[13px] capitalize text-[#171916] dark:text-[#f1f2ee]">
                      {order.status}
                    </td>
                    <td className="px-6 py-3 text-[13px] capitalize text-[#5c615a] dark:text-[#9aa097]">
                      {order.payment_status}
                    </td>
                    <td className="px-6 py-3 text-right font-mono-num text-[13px] font-semibold text-[#171916] dark:text-[#f1f2ee]">
                      ₹{Number(order.total).toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}

function MetricCell({
  label,
  value,
  meta,
  tone = 'neutral',
}: {
  label: string;
  value: string;
  meta: string;
  tone?: 'neutral' | 'warn';
}) {
  return (
    <div className="p-5 sm:p-6">
      <p className="text-[13px] font-medium text-[#5c615a] dark:text-[#9aa097]">{label}</p>
      <p
        className={`font-mono-num mt-2 text-[28px] font-semibold leading-none tracking-tight ${
          tone === 'warn'
            ? 'text-[#b45309] dark:text-[#f59e0b]'
            : 'text-[#171916] dark:text-[#f1f2ee]'
        }`}
      >
        {value}
      </p>
      <p className="mt-2 text-[12px] text-[#5c615a] dark:text-[#9aa097]">{meta}</p>
    </div>
  );
}
