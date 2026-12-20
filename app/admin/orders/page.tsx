import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { formatPrice } from '@/lib/utils';
import type { OrderStatus } from '@/types';
import OrderArchiveSelection from './OrderArchiveSelection';

export const dynamic = 'force-dynamic';

const PAGE_SIZE = 20;
const ORDER_STATUSES: OrderStatus[] = [
  'pending',
  'processing',
  'shipped',
  'delivered',
  'cancelled',
  'refunded',
];
const PAYMENT_STATUSES = ['pending', 'paid', 'failed', 'refunded'] as const;
const ORDER_SORTS = ['newest', 'oldest', 'amount_asc', 'amount_desc'] as const;

type SearchParams = {
  q?: string | string[];
  status?: string | string[];
  payment?: string | string[];
  from?: string | string[];
  to?: string | string[];
  sort?: string | string[];
  archived?: string | string[];
  page?: string | string[];
};

type OrderRow = {
  id: string;
  order_number: string;
  status: OrderStatus;
  payment_status: string;
  payment_method: string;
  total: number;
  created_at: string;
  shipping_address_id: string | null;
  user_id: string | null;
  notes: string | null;
  archived_at: string | null;
};

type AddressSummary = { id: string; full_name: string; phone: string | null };
type ProfileSummary = { id: string; full_name: string | null; email: string; phone: string | null };
type IdRow = { id: string };

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) redirect('/login?redirect=/admin/orders');

  const { data: isAdmin, error: adminError } =
    await supabase.rpc('is_store_admin');
  if (adminError || isAdmin !== true) redirect('/');

  const params = await searchParams;
  const queryValue = firstParam(params.q).trim().slice(0, 100);
  const statusValue = firstParam(params.status);
  const selectedStatus = ORDER_STATUSES.includes(statusValue as OrderStatus)
    ? statusValue as OrderStatus
    : '';
  const paymentValue = firstParam(params.payment);
  const selectedPayment = PAYMENT_STATUSES.includes(paymentValue as (typeof PAYMENT_STATUSES)[number])
    ? paymentValue
    : '';
  const dateFrom = validDateParam(firstParam(params.from));
  const dateTo = validDateParam(firstParam(params.to));
  const sortValue = firstParam(params.sort);
  const selectedSort = ORDER_SORTS.includes(sortValue as (typeof ORDER_SORTS)[number])
    ? sortValue as (typeof ORDER_SORTS)[number]
    : 'newest';
  const archiveValue = ['active', 'archived', 'all'].includes(firstParam(params.archived))
    ? firstParam(params.archived)
    : 'active';
  const filters = {
    query: queryValue,
    status: selectedStatus,
    payment: selectedPayment,
    from: dateFrom,
    to: dateTo,
    sort: selectedSort,
    archived: archiveValue,
  };
  const requestedPage = Number.parseInt(firstParam(params.page), 10);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0
    ? requestedPage
    : 1;

  let matchingOrderIds: string[] | null = null;
  if (queryValue) {
    const pattern = `%${queryValue.replace(/[\\%_]/g, '\\$&')}%`;
    const [orderNumberResult, notesResult, addressResult, addressPhoneResult, profileNameResult, profileEmailResult, profilePhoneResult] =
      await Promise.all([
        supabase.from('orders').select('id').ilike('order_number', pattern).limit(1000),
        supabase.from('orders').select('id').ilike('notes', pattern).limit(1000),
        supabase.from('addresses').select('id').ilike('full_name', pattern).limit(1000),
        supabase.from('addresses').select('id').ilike('phone', pattern).limit(1000),
        supabase.from('profiles').select('id').ilike('full_name', pattern).limit(1000),
        supabase.from('profiles').select('id').ilike('email', pattern).limit(1000),
        supabase.from('profiles').select('id').ilike('phone', pattern).limit(1000),
      ]);
    const searchError = orderNumberResult.error || notesResult.error ||
      addressResult.error || addressPhoneResult.error || profileNameResult.error ||
      profileEmailResult.error || profilePhoneResult.error;
    if (searchError) {
      return <LoadError message={`Unable to search orders: ${searchError.message}`} />;
    }

    const addressIds = [
      ...((addressResult.data ?? []) as IdRow[]).map((row) => row.id),
      ...((addressPhoneResult.data ?? []) as IdRow[]).map((row) => row.id),
    ];
    const userIds = [
      ...((profileNameResult.data ?? []) as IdRow[]).map((row) => row.id),
      ...((profileEmailResult.data ?? []) as IdRow[]).map((row) => row.id),
      ...((profilePhoneResult.data ?? []) as IdRow[]).map((row) => row.id),
    ];
    const [addressOrdersResult, profileOrdersResult] = await Promise.all([
      addressIds.length
      ? supabase.from('orders').select('id').in('shipping_address_id', [...new Set(addressIds)]).limit(1000)
        : Promise.resolve({ data: [], error: null }),
      userIds.length
        ? supabase.from('orders').select('id').in('user_id', [...new Set(userIds)]).limit(1000)
        : Promise.resolve({ data: [], error: null }),
    ]);
    const relatedOrderError = addressOrdersResult.error || profileOrdersResult.error;
    if (relatedOrderError) {
      return <LoadError message={`Unable to search customer orders: ${relatedOrderError.message}`} />;
    }
    matchingOrderIds = [...new Set([
      ...((orderNumberResult.data ?? []) as IdRow[]).map((row) => row.id),
      ...((notesResult.data ?? []) as IdRow[]).map((row) => row.id),
      ...((addressOrdersResult.data ?? []) as IdRow[]).map((row) => row.id),
      ...((profileOrdersResult.data ?? []) as IdRow[]).map((row) => row.id),
    ])];
  }

  const selectedColumns =
    'id, order_number, status, payment_status, payment_method, total, created_at, shipping_address_id, user_id, notes, archived_at';

  if (matchingOrderIds?.length === 0) {
    return (
      <OrdersPageContent
        orders={[]}
        total={0}
        page={1}
        pageCount={1}
        filters={filters}
      />
    );
  }

  function buildOrderQuery() {
    let orderQuery = supabase.from('orders').select(selectedColumns, { count: 'exact' });
    if (matchingOrderIds) orderQuery = orderQuery.in('id', matchingOrderIds);
    if (selectedStatus) orderQuery = orderQuery.eq('status', selectedStatus);
    if (selectedPayment) orderQuery = orderQuery.eq('payment_status', selectedPayment);
    if (dateFrom) orderQuery = orderQuery.gte('created_at', `${dateFrom}T00:00:00.000Z`);
    if (dateTo) {
      const exclusiveDate = new Date(`${dateTo}T00:00:00.000Z`);
      exclusiveDate.setUTCDate(exclusiveDate.getUTCDate() + 1);
      orderQuery = orderQuery.lt('created_at', exclusiveDate.toISOString());
    }
    if (archiveValue === 'active') orderQuery = orderQuery.is('archived_at', null);
    if (archiveValue === 'archived') orderQuery = orderQuery.not('archived_at', 'is', null);
    return orderQuery;
  }

  const sortColumn = selectedSort.startsWith('amount') ? 'total' : 'created_at';
  const ascending = selectedSort === 'oldest' || selectedSort === 'amount_asc';
  const countResult = await buildOrderQuery()
    .order(sortColumn, { ascending })
    .order('created_at', { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (countResult.error) {
    return <LoadError message={`Unable to load orders: ${countResult.error.message}`} />;
  }

  const total = countResult.count ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const ordersResult = safePage !== page
    ? await buildOrderQuery()
      .order(sortColumn, { ascending })
      .order('created_at', { ascending: false })
      .range((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE - 1)
    : countResult;
  if (ordersResult.error) {
    return <LoadError message={`Unable to load orders: ${ordersResult.error.message}`} />;
  }

  const orders = (ordersResult.data ?? []) as OrderRow[];
  const addressIds = [...new Set(orders.flatMap((order) =>
    order.shipping_address_id ? [order.shipping_address_id] : []
  ))];
  const userIds = [...new Set(orders.flatMap((order) =>
    order.user_id ? [order.user_id] : []
  ))];
  const [addressesResult, profilesResult] = await Promise.all([
    addressIds.length
      ? supabase.from('addresses').select('id, full_name, phone').in('id', addressIds)
      : Promise.resolve({ data: [], error: null }),
    userIds.length
      ? supabase.from('profiles').select('id, full_name, email, phone').in('id', userIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  const customerError = addressesResult.error || profilesResult.error;
  if (customerError) {
    return <LoadError message={`Unable to load order customers: ${customerError.message}`} />;
  }

  const addresses = new Map(
    ((addressesResult.data ?? []) as AddressSummary[]).map((address) => [address.id, address])
  );
  const profiles = new Map(
    ((profilesResult.data ?? []) as ProfileSummary[]).map((profile) => [profile.id, profile])
  );
  const listOrders = orders.map((order) => ({
    ...order,
    customerName:
      (order.shipping_address_id && addresses.get(order.shipping_address_id)?.full_name) ||
      (order.user_id && profiles.get(order.user_id)?.full_name) ||
      'Customer',
    customerEmail: (order.user_id && profiles.get(order.user_id)?.email) || '',
    customerPhone:
      (order.shipping_address_id && addresses.get(order.shipping_address_id)?.phone) ||
      (order.user_id && profiles.get(order.user_id)?.phone) ||
      '',
  }));

  return (
    <OrdersPageContent
      orders={listOrders}
      total={total}
      page={safePage}
      pageCount={pageCount}
      filters={filters}
    />
  );
}

function OrdersPageContent({
  orders,
  total,
  page,
  pageCount,
  filters,
}: {
  orders: Array<OrderRow & { customerName?: string; customerEmail?: string; customerPhone?: string }>;
  total: number;
  page: number;
  pageCount: number;
  filters: {
    query: string;
    status: string;
    payment: string;
    from: string;
    to: string;
    sort: (typeof ORDER_SORTS)[number];
    archived: string;
  };
}) {
  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <Link href="/admin" className="text-sm text-gray-600 hover:underline">
        ← Back to Dashboard
      </Link>
      <div className="mt-5">
        <h1 className="text-2xl font-semibold text-gray-900">Order Management</h1>
        <p className="mt-1 text-sm text-gray-600">{total} {total === 1 ? 'order' : 'orders'}</p>
      </div>

      <form method="get" className="mt-5 grid gap-3 rounded-xl border border-gray-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="min-w-56 flex-1 text-sm font-medium text-gray-700">
          Search orders or customers
          <input
            type="search"
            name="q"
            defaultValue={filters.query}
            maxLength={100}
            placeholder="Order number, name, email, or phone"
            className="mt-1 min-h-11 w-full rounded-lg border border-gray-300 px-3 font-normal"
          />
        </label>
        <label className="min-w-40 text-sm font-medium text-gray-700">
          Order status
          <select
            name="status"
            defaultValue={filters.status}
            className="mt-1 block min-h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm"
          >
            <option value="">All statuses</option>
            {ORDER_STATUSES.map((value) => (
              <option key={value} value={value}>{formatStatus(value)}</option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium text-gray-700">
          Payment status
          <select
            name="payment"
            defaultValue={filters.payment}
            className="mt-1 block min-h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm"
          >
            <option value="">All payment statuses</option>
            {PAYMENT_STATUSES.map((value) => (
              <option key={value} value={value}>{formatStatus(value)}</option>
            ))}
          </select>
        </label>
        <label className="text-sm font-medium text-gray-700">
          From date
          <input
            type="date"
            name="from"
            defaultValue={filters.from}
            className="mt-1 block min-h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm"
          />
        </label>
        <label className="text-sm font-medium text-gray-700">
          To date
          <input
            type="date"
            name="to"
            defaultValue={filters.to}
            className="mt-1 block min-h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm"
          />
        </label>
        <label className="text-sm font-medium text-gray-700">
          Sort by
          <select
            name="sort"
            defaultValue={filters.sort}
            className="mt-1 block min-h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm"
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="amount_desc">Highest amount</option>
            <option value="amount_asc">Lowest amount</option>
          </select>
        </label>
        <label className="text-sm font-medium text-gray-700">
          Archive visibility
          <select
            name="archived"
            defaultValue={filters.archived}
            className="mt-1 block min-h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm"
          >
            <option value="active">Active orders</option>
            <option value="archived">Archived orders</option>
            <option value="all">All orders</option>
          </select>
        </label>
        <button
          type="submit"
          className="min-h-11 self-end rounded-lg bg-gray-900 px-5 py-2 text-sm font-semibold text-white hover:bg-gray-700"
        >
          Apply filters
        </button>
      </form>

      {orders.some((order) => order.status === 'cancelled' && !order.archived_at) && (
        <OrderArchiveSelection
          key={orders
            .filter((order) => order.status === 'cancelled' && !order.archived_at)
            .map((order) => order.id)
            .join(':')}
          orders={orders
            .filter((order) => order.status === 'cancelled' && !order.archived_at)
            .map(({ id, order_number, total }) => ({ id, order_number, total }))}
        />
      )}

      {orders.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed border-gray-300 bg-white p-10 text-center text-sm text-gray-600">
          No orders found.
        </div>
      ) : (
        <>
          <div className="mt-6 space-y-3 md:hidden">
            {orders.map((order) => (
              <article key={order.id} className="rounded-xl border border-gray-200 bg-white p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <Link href={`/admin/orders/${order.id}`} className="font-semibold text-blue-700 hover:underline">
                      {order.order_number}
                    </Link>
                    <p className="mt-1 text-sm text-gray-700">{order.customerName}</p>
                    <p className="mt-1 text-xs text-gray-500">{formatDate(order.created_at)}</p>
                    {order.archived_at && <p className="mt-1 text-xs font-medium text-amber-800">Archived</p>}
                  </div>
                  <span className="font-semibold text-gray-900">{formatPrice(Number(order.total))}</span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2 border-t border-gray-100 pt-3">
                  <StatusBadge status={order.status} />
                  <PaymentBadge status={order.payment_status} />
                  <span className="rounded-full bg-gray-100 px-2.5 py-1 text-xs text-gray-700">
                    {formatStatus(order.payment_method)}
                  </span>
                </div>
              </article>
            ))}
          </div>
          <div className="mt-6 hidden overflow-x-auto rounded-xl border border-gray-200 bg-white md:block">
            <table className="w-full min-w-[900px] border-collapse text-left">
              <thead>
                <tr className="border-b border-gray-200 text-xs uppercase tracking-wide text-gray-500">
                  {['Order', 'Customer', 'Date', 'Total', 'Payment', 'Payment status', 'Order status'].map((heading) => (
                    <th key={heading} className="px-4 py-3 font-medium">{heading}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => (
                  <tr key={order.id} className="border-b border-gray-100 last:border-0">
                    <td className="px-4 py-3">
                      <Link href={`/admin/orders/${order.id}`} className="font-medium text-blue-700 hover:underline">
                        {order.order_number}
                      </Link>
                      {order.archived_at && <span className="ml-2 rounded-full bg-amber-50 px-2 py-1 text-xs text-amber-800">Archived</span>}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-700">
                      <span className="block">{order.customerName}</span>
                      {order.customerEmail && <span className="block text-xs text-gray-500">{order.customerEmail}</span>}
                      {order.customerPhone && <span className="block text-xs text-gray-500">{order.customerPhone}</span>}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-600">{formatDate(order.created_at)}</td>
                    <td className="px-4 py-3 text-sm font-medium text-gray-900">{formatPrice(Number(order.total))}</td>
                    <td className="px-4 py-3 text-sm text-gray-700">{formatStatus(order.payment_method)}</td>
                    <td className="px-4 py-3"><PaymentBadge status={order.payment_status} /></td>
                    <td className="px-4 py-3"><StatusBadge status={order.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <nav aria-label="Order pages" className="mt-5 flex items-center justify-between gap-4">
        <span className="text-sm text-gray-600">Page {page} of {pageCount}</span>
        <div className="flex gap-2">
          <PageLink page={page - 1} disabled={page <= 1} filters={filters}>
            Previous
          </PageLink>
          <PageLink page={page + 1} disabled={page >= pageCount} filters={filters}>
            Next
          </PageLink>
        </div>
      </nav>
    </main>
  );
}

function PageLink({
  page,
  disabled,
  filters,
  children,
}: {
  page: number;
  disabled: boolean;
  filters: {
    query: string;
    status: string;
    payment: string;
    from: string;
    to: string;
    sort: (typeof ORDER_SORTS)[number];
    archived: string;
  };
  children: React.ReactNode;
}) {
  const params = new URLSearchParams();
  if (filters.query) params.set('q', filters.query);
  if (filters.status) params.set('status', filters.status);
  if (filters.payment) params.set('payment', filters.payment);
  if (filters.from) params.set('from', filters.from);
  if (filters.to) params.set('to', filters.to);
  if (filters.sort !== 'newest') params.set('sort', filters.sort);
  if (filters.archived !== 'active') params.set('archived', filters.archived);
  params.set('page', String(page));

  return disabled ? (
    <span aria-disabled="true" className="rounded-lg border border-gray-200 px-4 py-2 text-sm text-gray-400">
      {children}
    </span>
  ) : (
    <Link href={`/admin/orders?${params.toString()}`} className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">
      {children}
    </Link>
  );
}

function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    pending: 'bg-amber-50 text-amber-700',
    processing: 'bg-blue-50 text-blue-700',
    shipped: 'bg-indigo-50 text-indigo-700',
    delivered: 'bg-green-50 text-green-700',
    cancelled: 'bg-red-50 text-red-700',
    refunded: 'bg-gray-100 text-gray-700',
  };
  return (
    <span className={`rounded-full px-2.5 py-1 text-xs ${styles[status] || 'bg-gray-100 text-gray-700'}`}>
      {formatStatus(status)}
    </span>
  );
}

function PaymentBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    pending: 'bg-amber-50 text-amber-700',
    paid: 'bg-green-50 text-green-700',
    failed: 'bg-red-50 text-red-700',
    refunded: 'bg-gray-100 text-gray-700',
  };
  return (
    <span className={`rounded-full px-2.5 py-1 text-xs ${styles[status] || 'bg-gray-100 text-gray-700'}`}>
      {formatStatus(status)}
    </span>
  );
}

function formatStatus(status: string) {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeZone: 'Asia/Kolkata',
  }).format(new Date(value));
}

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] ?? '' : value ?? '';
}

function validDateParam(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return '';
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value
    ? ''
    : value;
}

function LoadError({ message }: { message: string }) {
  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <Link href="/admin" className="text-sm text-gray-600 hover:underline">
        ← Back to Dashboard
      </Link>
      <p role="alert" className="mt-5 rounded-lg bg-red-50 p-4 text-sm text-red-700">{message}</p>
    </main>
  );
}
