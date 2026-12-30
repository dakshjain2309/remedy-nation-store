import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { formatPrice } from '@/lib/utils';
import type { OrderStatus } from '@/types';
import OrderArchiveSelection from './OrderArchiveSelection';
import OrderInvoiceBadge from '@/components/admin/OrderInvoiceBadge';
import OrderQuickActions from '@/components/admin/OrderQuickActions';
import OrderNumberSettingsPanel from '@/components/admin/OrderNumberSettingsPanel';
import { extractPaymentOptionLabel } from '@/lib/erp/live-orders';
import type { OrderNumberFormatConfig } from './actions';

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

type AddressSummary = {
  id: string;
  full_name: string;
  phone: string | null;
  address_line1: string;
  address_line2: string | null;
  city: string;
  state: string;
  postal_code: string;
  country: string;
};
type ProfileSummary = { id: string; full_name: string | null; email: string; phone: string | null };
type IdRow = { id: string };

const DEFAULT_ORDER_NUMBER_CONFIG: OrderNumberFormatConfig = {
  prefix: 'RN',
  separator: '-',
  include_year: true,
  padding: 4,
  next_sequence: 1,
};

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

  const { data: formatSetting } = await supabase
    .from('store_settings')
    .select('value')
    .eq('key', 'order_number_format')
    .maybeSingle();
  const rawFormat = formatSetting?.value as Partial<OrderNumberFormatConfig> | null;
  const orderNumberConfig: OrderNumberFormatConfig = {
    prefix: typeof rawFormat?.prefix === 'string' ? rawFormat.prefix : DEFAULT_ORDER_NUMBER_CONFIG.prefix,
    separator: typeof rawFormat?.separator === 'string' ? rawFormat.separator : DEFAULT_ORDER_NUMBER_CONFIG.separator,
    include_year: typeof rawFormat?.include_year === 'boolean' ? rawFormat.include_year : DEFAULT_ORDER_NUMBER_CONFIG.include_year,
    padding: typeof rawFormat?.padding === 'number' ? rawFormat.padding : DEFAULT_ORDER_NUMBER_CONFIG.padding,
    next_sequence: typeof rawFormat?.next_sequence === 'number' ? rawFormat.next_sequence : DEFAULT_ORDER_NUMBER_CONFIG.next_sequence,
  };

  if (matchingOrderIds?.length === 0) {
    return (
      <OrdersPageContent
        orders={[]}
        total={0}
        page={1}
        pageCount={1}
        filters={filters}
        orderNumberConfig={orderNumberConfig}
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
      ? supabase
          .from('addresses')
          .select('id, full_name, phone, address_line1, address_line2, city, state, postal_code, country')
          .in('id', addressIds)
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
  const listOrders = orders.map((order) => {
    const addr = order.shipping_address_id ? addresses.get(order.shipping_address_id) : undefined;
    return {
      ...order,
      customerName:
        addr?.full_name ||
        (order.user_id && profiles.get(order.user_id)?.full_name) ||
        'Customer',
      customerEmail: (order.user_id && profiles.get(order.user_id)?.email) || '',
      customerPhone:
        addr?.phone ||
        (order.user_id && profiles.get(order.user_id)?.phone) ||
        '',
      addressLine1: addr?.address_line1 || 'Address not provided',
      addressLine2: addr?.address_line2 || null,
      city: addr?.city || '',
      state: addr?.state || '',
      postalCode: addr?.postal_code || '',
      country: addr?.country || 'India',
      paymentOptionLabel: extractPaymentOptionLabel(order.notes, order.payment_method),
    };
  });

  return (
    <OrdersPageContent
      orders={listOrders}
      total={total}
      page={safePage}
      pageCount={pageCount}
      filters={filters}
      orderNumberConfig={orderNumberConfig}
    />
  );
}

function OrdersPageContent({
  orders,
  total,
  page,
  pageCount,
  filters,
  orderNumberConfig,
}: {
  orders: Array<
    OrderRow & {
      customerName?: string;
      customerEmail?: string;
      customerPhone?: string;
      addressLine1?: string;
      addressLine2?: string | null;
      city?: string;
      state?: string;
      postalCode?: string;
      country?: string;
      paymentOptionLabel?: string;
    }
  >;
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
  orderNumberConfig: OrderNumberFormatConfig;
}) {
  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#e5e5e0] pb-6 dark:border-[#2a2f2c]">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#171916] dark:text-[#f1f2ee]">
            Order Management
          </h1>
          <p className="mt-1.5 text-[13px] text-[#5c615a] dark:text-[#9aa097]">
            <span className="font-mono-num">{total}</span> {total === 1 ? 'order' : 'orders'}
          </p>
        </div>
        <Link
          href="/admin"
          className="text-[13px] font-medium text-[#5c615a] hover:text-[#171916] dark:text-[#9aa097] dark:hover:text-[#f1f2ee]"
        >
          Back to overview
        </Link>
      </div>

      <OrderNumberSettingsPanel initialConfig={orderNumberConfig} />

      <form
        method="get"
        className="mt-6 grid gap-3 rounded-xl border border-[#e5e5e0] bg-white p-4 dark:border-[#2a2f2c] dark:bg-[#181b19] sm:grid-cols-2 lg:grid-cols-4"
      >
        <label className="min-w-0 text-[13px] font-medium text-[#171916] dark:text-[#f1f2ee]">
          Search
          <input
            type="search"
            name="q"
            defaultValue={filters.query}
            maxLength={100}
            placeholder="Order #, name, or phone"
            className="mt-1 min-h-10 w-full rounded-lg border border-[#e5e5e0] bg-white px-3 text-[13px] font-normal text-[#171916] dark:border-[#2a2f2c] dark:bg-[#111312] dark:text-[#f1f2ee]"
          />
        </label>
        <label className="text-[13px] font-medium text-[#171916] dark:text-[#f1f2ee]">
          Order status
          <select
            name="status"
            defaultValue={filters.status}
            className="mt-1 block min-h-10 w-full rounded-lg border border-[#e5e5e0] bg-white px-3 text-[13px] font-normal text-[#171916] dark:border-[#2a2f2c] dark:bg-[#111312] dark:text-[#f1f2ee]"
          >
            <option value="">All statuses</option>
            {ORDER_STATUSES.map((value) => (
              <option key={value} value={value}>{formatStatus(value)}</option>
            ))}
          </select>
        </label>
        <label className="text-[13px] font-medium text-[#171916] dark:text-[#f1f2ee]">
          View
          <select
            name="archived"
            defaultValue={filters.archived}
            className="mt-1 block min-h-10 w-full rounded-lg border border-[#e5e5e0] bg-white px-3 text-[13px] font-normal text-[#171916] dark:border-[#2a2f2c] dark:bg-[#111312] dark:text-[#f1f2ee]"
          >
            <option value="active">Active orders</option>
            <option value="archived">Archived cancelled</option>
            <option value="all">All orders</option>
          </select>
        </label>
        <button
          type="submit"
          className="min-h-10 self-end rounded-lg bg-[#1c4532] px-5 py-2 text-[13px] font-semibold text-white hover:bg-[#153526] dark:bg-[#3d7a5c] cursor-pointer"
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
        <div className="mt-6 rounded-xl border border-dashed border-[#e5e5e0] bg-white p-12 text-center text-[14px] text-[#5c615a] dark:border-[#2a2f2c] dark:bg-[#181b19] dark:text-[#9aa097]">
          No orders found.
        </div>
      ) : (
        <div className="mt-6 overflow-x-auto rounded-xl border border-[#e5e5e0] bg-white dark:border-[#2a2f2c] dark:bg-[#181b19]">
          <table className="w-full min-w-[700px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[#e5e5e0] text-[12px] font-medium text-[#5c615a] dark:border-[#2a2f2c] dark:text-[#9aa097]">
                <th className="px-6 py-3">Order</th>
                <th className="px-6 py-3">Customer</th>
                <th className="px-6 py-3">Date</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3">Payment</th>
                <th className="px-6 py-3">GST Invoice</th>
                <th className="px-6 py-3 text-right">Total</th>
                <th className="px-6 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e5e5e0] text-[14px] dark:divide-[#2a2f2c]">
              {orders.map((order) => (
                <tr
                  key={order.id}
                  className="h-13 transition-colors hover:bg-[#f6f6f4] dark:hover:bg-[#212522]"
                >
                  <td className="px-6 py-3 font-mono-num text-[13px] font-semibold text-[#171916] dark:text-[#f1f2ee]">
                    {order.order_number}
                    {order.archived_at && (
                      <span className="ml-2 text-[11px] font-medium text-[#b45309] dark:text-[#f59e0b]">
                        Archived
                      </span>
                    )}
                  </td>
                  <td className="px-6 py-3 font-medium text-[#171916] dark:text-[#f1f2ee]">
                    {order.customerName}
                  </td>
                  <td className="px-6 py-3 font-mono-num text-[13px] text-[#5c615a] dark:text-[#9aa097]">
                    {formatDate(order.created_at)}
                  </td>
                  <td className="px-6 py-3"><StatusText status={order.status} /></td>
                  <td className="px-6 py-3"><PaymentText status={order.payment_status} /></td>
                  <td className="px-6 py-3"><OrderInvoiceBadge orderId={order.id} /></td>
                  <td className="px-6 py-3 text-right font-mono-num text-[13px] font-semibold text-[#171916] dark:text-[#f1f2ee]">
                    {formatPrice(Number(order.total))}
                  </td>
                  <td className="px-6 py-3 text-right">
                    <OrderQuickActions
                      orderId={order.id}
                      status={order.status}
                      archived={Boolean(order.archived_at)}
                      labelData={{
                        order_number: order.order_number,
                        created_at: order.created_at,
                        payment_option_label: order.paymentOptionLabel || order.payment_method.toUpperCase(),
                        payment_status: order.payment_status,
                        total: Number(order.total || 0),
                        customer_name: order.customerName || 'Customer',
                        customer_phone: order.customerPhone || '',
                        address_line1: order.addressLine1 || 'Address not provided',
                        address_line2: order.addressLine2,
                        city: order.city || '',
                        state: order.state || '',
                        postal_code: order.postalCode || '',
                        country: order.country || 'India',
                      }}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <nav aria-label="Order pages" className="mt-5 flex items-center justify-between gap-4">
        <span className="font-mono-num text-[13px] text-[#5c615a] dark:text-[#9aa097]">
          Page {page} of {pageCount}
        </span>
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
    <span aria-disabled="true" className="rounded-lg border border-[#e5e5e0] px-4 py-2 text-[13px] text-[#9aa097] dark:border-[#2a2f2c]">
      {children}
    </span>
  ) : (
    <Link
      href={`/admin/orders?${params.toString()}`}
      className="rounded-lg border border-[#e5e5e0] bg-white px-4 py-2 text-[13px] font-medium text-[#171916] hover:bg-[#efefeb] dark:border-[#2a2f2c] dark:bg-[#181b19] dark:text-[#f1f2ee] dark:hover:bg-[#212522]"
    >
      {children}
    </Link>
  );
}

function StatusText({ status }: { status: string }) {
  const styles: Record<string, string> = {
    pending: 'text-[#b45309] dark:text-[#f59e0b]',
    processing: 'text-[#171916] dark:text-[#f1f2ee]',
    shipped: 'text-[#1c4532] dark:text-[#7bc49f]',
    delivered: 'text-[#15803d] dark:text-[#4ade80]',
    cancelled: 'text-[#b91c1c] dark:text-[#f87171]',
    refunded: 'text-[#5c615a] dark:text-[#9aa097]',
  };
  return (
    <span className={`text-[13px] font-medium ${styles[status] || 'text-[#5c615a]'}`}>
      {formatStatus(status)}
    </span>
  );
}

function PaymentText({ status }: { status: string }) {
  const styles: Record<string, string> = {
    pending: 'text-[#b45309] dark:text-[#f59e0b]',
    paid: 'text-[#15803d] dark:text-[#4ade80]',
    failed: 'text-[#b91c1c] dark:text-[#f87171]',
    refunded: 'text-[#5c615a] dark:text-[#9aa097]',
  };
  return (
    <span className={`text-[13px] font-medium ${styles[status] || 'text-[#5c615a]'}`}>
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
      <Link href="/admin" className="text-[13px] font-medium text-[#5c615a] hover:underline">
        ← Back to Dashboard
      </Link>
      <p role="alert" className="mt-5 rounded-lg border border-[#b91c1c]/25 bg-[#fef2f2] p-4 text-[13px] text-[#b91c1c]">
        {message}
      </p>
    </main>
  );
}
