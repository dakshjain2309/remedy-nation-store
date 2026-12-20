import { Suspense } from 'react';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import type { OrderStatus, PaymentMethod, PaymentStatus } from '@/types';

export const dynamic = 'force-dynamic';

const LOW_STOCK_THRESHOLD = 5;

type RecentOrder = {
  id: string;
  order_number: string;
  created_at: string;
  customer_name: string;
  total: number;
  status: OrderStatus;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
};

type DashboardSummary = {
  total_orders: number;
  paid_revenue: number;
  unpaid_cod_value: number;
  pending_orders: number;
  low_stock_products: number;
  recent_orders: RecentOrder[];
};

const QUICK_LINKS = [
  {
    href: '/admin/products',
    title: 'Products',
    description: 'Manage your product catalog and stock.',
    action: 'Manage Products',
  },
  {
    href: '/admin/orders',
    title: 'Orders',
    description: 'Review orders and update fulfilment.',
    action: 'Manage Orders',
  },
  {
    href: '/admin/shipping',
    title: 'Shipping Management',
    description: 'Record courier, tracking, and delivery details.',
    action: 'Manage Shipments',
  },
  {
    href: '/admin/content/homepage',
    title: 'Homepage Editor',
    description: 'Edit homepage sections and publishing.',
    action: 'Edit Homepage',
  },
  {
    href: '/admin/content/media',
    title: 'Media Library',
    description: 'Manage private CMS images.',
    action: 'Manage Media',
  },
];

export default async function AdminDashboard() {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect('/login?redirect=/admin');
  }

  const { data: isAdmin, error: adminError } =
    await supabase.rpc('is_store_admin');
  if (adminError || isAdmin !== true) redirect('/');

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <header>
        <h1 className="text-2xl font-semibold text-gray-900">
          Remedy Nation Admin Dashboard
        </h1>
        <p className="mt-1 text-sm text-gray-600">
          Store performance and recent activity.
        </p>
      </header>

      <section
        aria-label="Store metrics"
        className="mt-6"
        aria-live="polite"
      >
        <Suspense fallback={<MetricsLoading />}>
          <DashboardMetrics />
        </Suspense>
      </section>

      <section aria-labelledby="quick-links-heading" className="mt-8">
        <h2 id="quick-links-heading" className="text-lg font-semibold text-gray-900">
          Quick navigation
        </h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {QUICK_LINKS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-xl border border-gray-200 bg-white p-5 text-gray-900 transition hover:border-gray-400 hover:shadow-sm"
            >
              <h3 className="font-semibold">{item.title}</h3>
              <p className="mt-2 min-h-10 text-sm text-gray-600">
                {item.description}
              </p>
              <span className="mt-4 inline-block text-sm font-medium text-blue-700">
                {item.action} →
              </span>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}

async function DashboardMetrics() {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('admin_dashboard_summary', {
    p_low_stock_threshold: LOW_STOCK_THRESHOLD,
  });

  if (error) {
    return (
      <MetricsError message={`Unable to load dashboard metrics: ${error.message}`} />
    );
  }

  const summary = parseSummary(data);
  if (!summary) {
    return (
      <MetricsError message="Dashboard summary returned unexpected data. Verify the admin_dashboard_summary database function." />
    );
  }

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <MetricCard
          label="Total orders"
          value={summary.total_orders.toLocaleString('en-IN')}
          detail="All recorded orders"
        />
        <MetricCard
          label="Paid revenue"
          value={formatCurrency(summary.paid_revenue)}
          detail="Orders with payment status paid"
        />
        <MetricCard
          label="Unpaid COD value"
          value={formatCurrency(summary.unpaid_cod_value)}
          detail="Pending COD orders, excluding cancelled or refunded"
        />
        <MetricCard
          label="Pending orders"
          value={summary.pending_orders.toLocaleString('en-IN')}
          detail="Awaiting processing"
        />
        <MetricCard
          label="Low-stock products"
          value={summary.low_stock_products.toLocaleString('en-IN')}
          detail={`Active products with stock below ${LOW_STOCK_THRESHOLD}`}
        />
      </div>

      <section aria-labelledby="recent-orders-heading" className="mt-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="recent-orders-heading" className="text-lg font-semibold text-gray-900">
              Recent orders
            </h2>
            <p className="mt-1 text-sm text-gray-600">Latest 8 orders</p>
          </div>
          <Link href="/admin/orders" className="text-sm font-medium text-blue-700 hover:underline">
            View all orders →
          </Link>
        </div>

        {summary.recent_orders.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-gray-300 bg-white p-8 text-center text-sm text-gray-600">
            No orders have been placed yet.
          </div>
        ) : (
          <>
            <div className="mt-4 space-y-3 md:hidden">
              {summary.recent_orders.map((order) => (
                <RecentOrderCard key={order.id} order={order} />
              ))}
            </div>
            <div className="mt-4 hidden overflow-x-auto rounded-xl border border-gray-200 bg-white md:block">
              <table className="w-full min-w-[850px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-gray-200 text-xs uppercase tracking-wide text-gray-500">
                    {['Order', 'Date', 'Customer', 'Amount', 'Fulfilment'].map((heading) => (
                      <th key={heading} className="px-4 py-3 font-medium">{heading}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {summary.recent_orders.map((order) => (
                    <tr key={order.id} className="border-b border-gray-100 last:border-0">
                      <td className="px-4 py-3">
                        <Link
                          href={`/admin/orders/${order.id}`}
                          className="font-medium text-blue-700 hover:underline"
                        >
                          {order.order_number}
                        </Link>
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-600">
                        {formatDate(order.created_at)}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-700">
                        {order.customer_name}
                      </td>
                      <td className="px-4 py-3 text-sm font-medium text-gray-900">
                        {formatCurrency(order.total)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={order.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </>
  );
}

function MetricCard({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <article className="rounded-xl border border-gray-200 bg-white p-5">
      <h2 className="text-sm font-medium text-gray-600">{label}</h2>
      <p className="mt-2 text-2xl font-semibold text-gray-900">{value}</p>
      <p className="mt-1 text-xs text-gray-500">{detail}</p>
    </article>
  );
}

function RecentOrderCard({ order }: { order: RecentOrder }) {
  return (
    <article className="rounded-xl border border-gray-200 bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <Link
            href={`/admin/orders/${order.id}`}
            className="font-semibold text-blue-700 hover:underline"
          >
            {order.order_number}
          </Link>
          <p className="mt-1 text-sm text-gray-700">{order.customer_name}</p>
          <p className="mt-1 text-xs text-gray-500">{formatDate(order.created_at)}</p>
        </div>
        <span className="font-semibold text-gray-900">{formatCurrency(order.total)}</span>
      </div>
      <div className="mt-3 flex flex-wrap gap-2 border-t border-gray-100 pt-3">
        <StatusBadge status={order.status} />
        <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs text-gray-700">
          {formatLabel(order.payment_method)}
        </span>
        <span className={`rounded-full px-2.5 py-1 text-xs ${
          order.payment_status === 'paid'
            ? 'bg-green-50 text-green-700'
            : 'bg-amber-50 text-amber-700'
        }`}>
          {formatLabel(order.payment_status)}
        </span>
      </div>
    </article>
  );
}

function StatusBadge({ status }: { status: OrderStatus }) {
  const styles: Record<OrderStatus, string> = {
    pending: 'bg-amber-50 text-amber-700',
    processing: 'bg-blue-50 text-blue-700',
    shipped: 'bg-indigo-50 text-indigo-700',
    delivered: 'bg-green-50 text-green-700',
    cancelled: 'bg-red-50 text-red-700',
    refunded: 'bg-gray-100 text-gray-700',
  };
  return (
    <span className={`rounded-full px-2.5 py-1 text-xs ${styles[status]}`}>
      {formatLabel(status)}
    </span>
  );
}

function MetricsLoading() {
  return (
    <div aria-label="Loading dashboard metrics" aria-busy="true">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 5 }, (_, index) => (
          <div key={index} className="h-28 animate-pulse rounded-xl bg-gray-100" />
        ))}
      </div>
      <div className="mt-8 h-64 animate-pulse rounded-xl bg-gray-100" />
    </div>
  );
}

function MetricsError({ message }: { message: string }) {
  return (
    <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-800">
      <h2 className="font-semibold">Dashboard data unavailable</h2>
      <p className="mt-1 break-words">{message}</p>
    </div>
  );
}

function parseSummary(value: unknown): DashboardSummary | null {
  const candidate = Array.isArray(value) ? value[0] : value;
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return null;
  const row = candidate as Record<string, unknown>;
  const totalOrders = parseNonNegativeNumber(row.total_orders);
  const paidRevenue = parseNonNegativeNumber(row.paid_revenue);
  const unpaidCodValue = parseNonNegativeNumber(row.unpaid_cod_value);
  const pendingOrders = parseNonNegativeNumber(row.pending_orders);
  const lowStockProducts = parseNonNegativeNumber(row.low_stock_products);

  if (
    totalOrders === null ||
    paidRevenue === null ||
    unpaidCodValue === null ||
    pendingOrders === null ||
    lowStockProducts === null ||
    !Array.isArray(row.recent_orders)
  ) {
    return null;
  }

  const recentOrders = row.recent_orders.map(parseRecentOrder);
  if (recentOrders.some((order) => order === null)) return null;

  return {
    total_orders: totalOrders,
    paid_revenue: paidRevenue,
    unpaid_cod_value: unpaidCodValue,
    pending_orders: pendingOrders,
    low_stock_products: lowStockProducts,
    recent_orders: recentOrders as RecentOrder[],
  };
}

function parseRecentOrder(value: unknown): RecentOrder | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const total = parseNonNegativeNumber(row.total);
  const orderStatuses: OrderStatus[] = [
    'pending', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded',
  ];
  const paymentMethods: PaymentMethod[] = ['stripe', 'paypal', 'cod'];
  const paymentStatuses: PaymentStatus[] = ['pending', 'paid', 'failed', 'refunded'];

  if (
    typeof row.id !== 'string' ||
    typeof row.order_number !== 'string' ||
    typeof row.created_at !== 'string' ||
    typeof row.customer_name !== 'string' ||
    total === null ||
    typeof row.status !== 'string' ||
    !orderStatuses.includes(row.status as OrderStatus) ||
    typeof row.payment_method !== 'string' ||
    !paymentMethods.includes(row.payment_method as PaymentMethod) ||
    typeof row.payment_status !== 'string' ||
    !paymentStatuses.includes(row.payment_status as PaymentStatus)
  ) {
    return null;
  }

  return {
    id: row.id,
    order_number: row.order_number,
    created_at: row.created_at,
    customer_name: row.customer_name,
    total,
    status: row.status as OrderStatus,
    payment_method: row.payment_method as PaymentMethod,
    payment_status: row.payment_status as PaymentStatus,
  };
}

function parseNonNegativeNumber(value: unknown) {
  const parsed = typeof value === 'number' || typeof value === 'string'
    ? Number(value)
    : Number.NaN;
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(value);
}

function formatLabel(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeZone: 'Asia/Kolkata',
  }).format(new Date(value));
}
