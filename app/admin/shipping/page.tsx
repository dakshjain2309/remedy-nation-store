import Link from 'next/link';
import { requireStoreAdmin } from '@/lib/admin/authorization';

export const dynamic = 'force-dynamic';

const PAGE_SIZE = 20;
const SHIPMENT_STATUSES = [
  'ready',
  'shipped',
  'in_transit',
  'out_for_delivery',
  'delivered',
  'returned',
  'cancelled',
] as const;

type ShipmentStatus = (typeof SHIPMENT_STATUSES)[number];
type ShipmentRow = {
  id: string;
  order_id: string;
  courier_name: string;
  tracking_number: string;
  tracking_url: string | null;
  status: ShipmentStatus;
  dispatched_at: string | null;
  delivered_at: string | null;
  created_at: string;
};
type OrderNumberRow = { id: string; order_number: string };
type SearchParams = {
  q?: string | string[];
  status?: string | string[];
  page?: string | string[];
};

export default async function AdminShippingPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  let supabase: Awaited<ReturnType<typeof requireStoreAdmin>>;
  try {
    supabase = await requireStoreAdmin();
  } catch (error) {
    return (
      <ShippingError
        message={error instanceof Error ? error.message : 'Administrator access is required.'}
      />
    );
  }

  const [allCount, readyCount, inTransitCount, deliveredCount, params] =
    await Promise.all([
      supabase.from('shipments').select('id', { count: 'exact', head: true }),
      supabase.from('shipments').select('id', { count: 'exact', head: true })
        .eq('status', 'ready'),
      supabase.from('shipments').select('id', { count: 'exact', head: true })
        .in('status', ['shipped', 'in_transit', 'out_for_delivery']),
      supabase.from('shipments').select('id', { count: 'exact', head: true })
        .eq('status', 'delivered'),
      searchParams,
    ]);

  const statsError = allCount.error || readyCount.error ||
    inTransitCount.error || deliveredCount.error;
  if (statsError) {
    return <ShippingError message={`Unable to load shipment statistics: ${statsError.message}`} />;
  }

  const search = firstParam(params.q).trim().slice(0, 100);
  const statusValue = firstParam(params.status);
  const selectedStatus = SHIPMENT_STATUSES.includes(statusValue as ShipmentStatus)
    ? statusValue as ShipmentStatus
    : '';
  const requestedPage = Number.parseInt(firstParam(params.page), 10);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0
    ? requestedPage
    : 1;

  let matchingShipmentIds: string[] | null = null;
  if (search) {
    const pattern = `%${search.replace(/[\\%_]/g, '\\$&')}%`;
    const [courierResult, trackingResult, orderResult] = await Promise.all([
      supabase.from('shipments').select('id').ilike('courier_name', pattern).limit(1000),
      supabase.from('shipments').select('id').ilike('tracking_number', pattern).limit(1000),
      supabase.from('orders').select('id').ilike('order_number', pattern).limit(1000),
    ]);
    const error = courierResult.error || trackingResult.error || orderResult.error;
    if (error) return <ShippingError message={`Unable to search shipments: ${error.message}`} />;

    const matchingOrderIds = ((orderResult.data ?? []) as Array<{ id: string }>)
      .map((order) => order.id);
    const orderShipmentResult = matchingOrderIds.length
      ? await supabase.from('shipments').select('id')
          .in('order_id', matchingOrderIds).limit(1000)
      : { data: [], error: null };
    if (orderShipmentResult.error) {
      return <ShippingError message={`Unable to search order shipments: ${orderShipmentResult.error.message}`} />;
    }

    matchingShipmentIds = [...new Set([
      ...((courierResult.data ?? []) as Array<{ id: string }>).map((row) => row.id),
      ...((trackingResult.data ?? []) as Array<{ id: string }>).map((row) => row.id),
      ...((orderShipmentResult.data ?? []) as Array<{ id: string }>).map((row) => row.id),
    ])];
  }

  if (matchingShipmentIds?.length === 0) {
    return (
      <ShippingPageContent
        shipments={[]}
        orderNumbers={new Map()}
        stats={shipmentStats(allCount.count, readyCount.count, inTransitCount.count, deliveredCount.count)}
        total={0}
        page={1}
        pageCount={1}
        search={search}
        status={selectedStatus}
      />
    );
  }

  let query = supabase.from('shipments').select(
    'id, order_id, courier_name, tracking_number, tracking_url, status, dispatched_at, delivered_at, created_at',
    { count: 'exact' }
  );
  if (matchingShipmentIds) query = query.in('id', matchingShipmentIds);
  if (selectedStatus) query = query.eq('status', selectedStatus);
  let result = await query
    .order('created_at', { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);
  if (result.error) {
    return <ShippingError message={`Unable to load shipments: ${result.error.message}`} />;
  }

  const total = result.count ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  if (safePage !== page) {
    let correctedQuery = supabase.from('shipments').select(
      'id, order_id, courier_name, tracking_number, tracking_url, status, dispatched_at, delivered_at, created_at',
      { count: 'exact' }
    );
    if (matchingShipmentIds) correctedQuery = correctedQuery.in('id', matchingShipmentIds);
    if (selectedStatus) correctedQuery = correctedQuery.eq('status', selectedStatus);
    result = await correctedQuery
      .order('created_at', { ascending: false })
      .range((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE - 1);
    if (result.error) {
      return <ShippingError message={`Unable to load shipments: ${result.error.message}`} />;
    }
  }

  const shipments = (result.data ?? []) as ShipmentRow[];
  const orderIds = [...new Set(shipments.map((shipment) => shipment.order_id))];
  const ordersResult = orderIds.length
    ? await supabase.from('orders').select('id, order_number').in('id', orderIds)
    : { data: [], error: null };
  if (ordersResult.error) {
    return <ShippingError message={`Unable to load shipment order numbers: ${ordersResult.error.message}`} />;
  }
  const orderNumbers = new Map(
    ((ordersResult.data ?? []) as OrderNumberRow[]).map((order) => [
      order.id,
      order.order_number,
    ])
  );

  return (
    <ShippingPageContent
      shipments={shipments}
      orderNumbers={orderNumbers}
      stats={shipmentStats(allCount.count, readyCount.count, inTransitCount.count, deliveredCount.count)}
      total={total}
      page={safePage}
      pageCount={pageCount}
      search={search}
      status={selectedStatus}
    />
  );
}

function ShippingPageContent({
  shipments,
  orderNumbers,
  stats,
  total,
  page,
  pageCount,
  search,
  status,
}: {
  shipments: ShipmentRow[];
  orderNumbers: Map<string, string>;
  stats: ReturnType<typeof shipmentStats>;
  total: number;
  page: number;
  pageCount: number;
  search: string;
  status: string;
}) {
  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <Link href="/admin" className="text-sm text-gray-600 hover:underline">
        ← Back to Dashboard
      </Link>
      <header className="mt-5">
        <h1 className="text-2xl font-semibold text-gray-900">Shipping Management</h1>
        <p className="mt-1 text-sm text-gray-600">
          Review and update manually recorded shipments.
        </p>
      </header>

      <section aria-label="Shipment statistics" className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total shipments" value={stats.total} />
        <StatCard label="Ready to ship" value={stats.ready} />
        <StatCard label="In transit" value={stats.inTransit} />
        <StatCard label="Delivered" value={stats.delivered} />
      </section>

      <form method="get" className="mt-6 flex flex-wrap items-end gap-3 rounded-xl border border-gray-200 bg-white p-4">
        <label className="min-w-56 flex-1 text-sm font-medium text-gray-700">
          Search shipments
          <input
            type="search"
            name="q"
            defaultValue={search}
            maxLength={100}
            placeholder="Order number, courier, or tracking number"
            className="mt-1 min-h-11 w-full rounded-lg border border-gray-300 px-3 font-normal"
          />
        </label>
        <label className="min-w-44 text-sm font-medium text-gray-700">
          Shipment status
          <select
            name="status"
            defaultValue={status}
            className="mt-1 block min-h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm"
          >
            <option value="">All statuses</option>
            {SHIPMENT_STATUSES.map((value) => (
              <option key={value} value={value}>{formatStatus(value)}</option>
            ))}
          </select>
        </label>
        <button type="submit" className="min-h-11 rounded-lg bg-gray-900 px-5 py-2 text-sm font-semibold text-white hover:bg-gray-700">
          Search
        </button>
      </form>

      {shipments.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed border-gray-300 bg-white p-10 text-center">
          <p className="text-sm text-gray-600">
            {search || status ? 'No shipments match these filters.' : 'No shipments have been created yet.'}
          </p>
          <p className="mt-2 text-sm text-gray-500">
            Create or edit shipment details from an order’s detail page.
          </p>
        </div>
      ) : (
        <>
          <div className="mt-6 space-y-3 md:hidden">
            {shipments.map((shipment) => (
              <ShipmentCard
                key={shipment.id}
                shipment={shipment}
                orderNumber={orderNumbers.get(shipment.order_id)}
              />
            ))}
          </div>
          <div className="mt-6 hidden overflow-x-auto rounded-xl border border-gray-200 bg-white md:block">
            <table className="w-full min-w-[980px] border-collapse text-left">
              <thead>
                <tr className="border-b border-gray-200 text-xs uppercase tracking-wide text-gray-500">
                  {['Order', 'Courier', 'Tracking number', 'Status', 'Dispatched', 'Delivered', ''].map((heading, index) => (
                    <th key={`${heading}-${index}`} className="px-4 py-3 font-medium">{heading}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shipments.map((shipment) => (
                  <tr key={shipment.id} className="border-b border-gray-100 last:border-0">
                    <td className="px-4 py-3 text-sm font-medium">
                      <Link
                        href={`/admin/orders/${shipment.order_id}`}
                        className="text-blue-700 hover:underline"
                      >
                        {orderNumbers.get(shipment.order_id) ?? 'View order'}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-700">{shipment.courier_name}</td>
                    <td className="px-4 py-3 text-sm text-gray-700">
                      {shipment.tracking_url ? (
                        <a href={shipment.tracking_url} target="_blank" rel="noopener noreferrer" className="hover:underline">
                          {shipment.tracking_number}
                        </a>
                      ) : shipment.tracking_number}
                    </td>
                    <td className="px-4 py-3"><StatusBadge status={shipment.status} /></td>
                    <td className="px-4 py-3 text-sm text-gray-600">{formatDate(shipment.dispatched_at)}</td>
                    <td className="px-4 py-3 text-sm text-gray-600">{formatDate(shipment.delivered_at)}</td>
                    <td className="px-4 py-3">
                      <Link href={`/admin/orders/${shipment.order_id}`} className="text-sm font-medium text-blue-700 hover:underline">
                        View order
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <nav aria-label="Shipment pages" className="mt-5 flex items-center justify-between gap-4">
        <span className="text-sm text-gray-600">Page {page} of {pageCount} · {total} shipments</span>
        <div className="flex gap-2">
          <PageLink page={page - 1} disabled={page <= 1} search={search} status={status}>Previous</PageLink>
          <PageLink page={page + 1} disabled={page >= pageCount} search={search} status={status}>Next</PageLink>
        </div>
      </nav>
    </main>
  );
}

function ShipmentCard({
  shipment,
  orderNumber,
}: {
  shipment: ShipmentRow;
  orderNumber?: string;
}) {
  return (
    <article className="rounded-xl border border-gray-200 bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <Link href={`/admin/orders/${shipment.order_id}`} className="font-semibold text-blue-700 hover:underline">
            {orderNumber ?? 'View order'}
          </Link>
          <p className="mt-1 text-sm font-medium text-gray-900">{shipment.courier_name}</p>
          {shipment.tracking_url ? (
            <a href={shipment.tracking_url} target="_blank" rel="noopener noreferrer" className="mt-1 block break-all text-sm text-blue-700 hover:underline">
              {shipment.tracking_number}
            </a>
          ) : (
            <p className="mt-1 break-all text-sm text-gray-700">{shipment.tracking_number}</p>
          )}
        </div>
        <StatusBadge status={shipment.status} />
      </div>
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 border-t border-gray-100 pt-3 text-xs text-gray-600">
        <span>Dispatched: {formatDate(shipment.dispatched_at)}</span>
        <span>Delivered: {formatDate(shipment.delivered_at)}</span>
      </div>
    </article>
  );
}

function shipmentStats(
  total: number | null,
  ready: number | null,
  inTransit: number | null,
  delivered: number | null
) {
  return {
    total: total ?? 0,
    ready: ready ?? 0,
    inTransit: inTransit ?? 0,
    delivered: delivered ?? 0,
  };
}

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <article className="rounded-xl border border-gray-200 bg-white p-5">
      <h2 className="text-sm font-medium text-gray-600">{label}</h2>
      <p className="mt-2 text-2xl font-semibold text-gray-900">{value.toLocaleString('en-IN')}</p>
    </article>
  );
}

function StatusBadge({ status }: { status: ShipmentStatus }) {
  const styles: Record<ShipmentStatus, string> = {
    ready: 'bg-amber-50 text-amber-700',
    shipped: 'bg-blue-50 text-blue-700',
    in_transit: 'bg-indigo-50 text-indigo-700',
    out_for_delivery: 'bg-violet-50 text-violet-700',
    delivered: 'bg-green-50 text-green-700',
    returned: 'bg-red-50 text-red-700',
    cancelled: 'bg-gray-100 text-gray-700',
  };
  return (
    <span className={`rounded-full px-2.5 py-1 text-xs ${styles[status]}`}>
      {formatStatus(status)}
    </span>
  );
}

function PageLink({
  page,
  disabled,
  search,
  status,
  children,
}: {
  page: number;
  disabled: boolean;
  search: string;
  status: string;
  children: React.ReactNode;
}) {
  const params = new URLSearchParams();
  if (search) params.set('q', search);
  if (status) params.set('status', status);
  params.set('page', String(page));

  return disabled ? (
    <span aria-disabled="true" className="rounded-lg border border-gray-200 px-4 py-2 text-sm text-gray-400">
      {children}
    </span>
  ) : (
    <Link href={`/admin/shipping?${params.toString()}`} className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">
      {children}
    </Link>
  );
}

function formatStatus(status: string) {
  return status.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatDate(value: string | null) {
  if (!value) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeZone: 'Asia/Kolkata',
  }).format(new Date(value));
}

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] ?? '' : value ?? '';
}

function ShippingError({ message }: { message: string }) {
  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <Link href="/admin" className="text-sm text-gray-600 hover:underline">← Back to Dashboard</Link>
      <p role="alert" className="mt-5 rounded-lg bg-red-50 p-4 text-sm text-red-700">{message}</p>
    </main>
  );
}
