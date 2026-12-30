import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { requireStoreAdmin } from '@/lib/admin/authorization';
import { formatPrice } from '@/lib/utils';
import type { Address, Order, OrderItem, OrderStatus, Profile } from '@/types';
import {
  extractGuestEmail,
  extractPaymentOptionLabel,
  extractPaymentReference,
  type LiveOrderForErp,
} from '@/lib/erp/live-orders';
import { extractOrderShippingInfo } from '@/lib/orders/shipping-info';
import OrderStatusForm from '../OrderStatusForm';
import OrderInvoicePanel from '@/components/admin/OrderInvoicePanel';
import OrderActionsBar from '@/components/admin/OrderActionsBar';
import OrderShippingForm from '@/components/admin/OrderShippingForm';

export const dynamic = 'force-dynamic';

type OrderItemRow = Pick<
  OrderItem,
  'id' | 'product_id' | 'variant_id' | 'quantity' | 'unit_price' |
  'total_price' | 'product_name' | 'variant_name' | 'created_at'
>;
type CustomerProfile = Pick<Profile, 'full_name' | 'email' | 'phone'>;
type OrderAddress = Pick<
  Address,
  'full_name' | 'address_line1' | 'address_line2' | 'city' |
  'state' | 'postal_code' | 'country' | 'phone'
>;
type OrderEvent = {
  id: string;
  event_type: 'created' | 'status_changed' | 'payment_status_changed' | 'archived';
  previous_value: string | null;
  new_value: string | null;
  actor_id: string | null;
  created_at: string;
};
type EventActor = { id: string; full_name: string | null; email: string };

export default async function AdminOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const authClient = await createClient();
  const {
    data: { user },
    error: authError,
  } = await authClient.auth.getUser();
  if (authError || !user) {
    redirect(`/login?redirect=${encodeURIComponent(`/admin/orders/${id}`)}`);
  }

  let supabase: Awaited<ReturnType<typeof requireStoreAdmin>>;
  try {
    supabase = await requireStoreAdmin();
  } catch {
    redirect('/');
  }

  const { data: orderData, error: orderError } = await supabase
    .from('orders')
    .select('*')
    .eq('id', id)
    .maybeSingle();
  if (orderError) {
    return <OrderLoadError message={`Unable to load order: ${orderError.message}`} />;
  }
  if (!orderData) notFound();

  const order = orderData as Order & { archived_at: string | null; archived_by: string | null };
  const [itemsResult, addressResult, billingAddressResult, profileResult, eventsResult] = await Promise.all([
    supabase
      .from('order_items')
      .select('id, product_id, variant_id, quantity, unit_price, total_price, product_name, variant_name, created_at')
      .eq('order_id', order.id)
      .order('created_at', { ascending: true }),
    order.shipping_address_id
      ? supabase
          .from('addresses')
          .select('full_name, address_line1, address_line2, city, state, postal_code, country, phone')
          .eq('id', order.shipping_address_id)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    order.billing_address_id
      ? supabase
          .from('addresses')
          .select('full_name, address_line1, address_line2, city, state, postal_code, country, phone')
          .eq('id', order.billing_address_id)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    order.user_id
      ? supabase
          .from('profiles')
          .select('full_name, email, phone')
          .eq('id', order.user_id)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    supabase
      .from('order_admin_events')
      .select('id, event_type, previous_value, new_value, actor_id, created_at')
      .eq('order_id', order.id)
      .order('created_at', { ascending: true }),
  ]);
  const relatedError = itemsResult.error || addressResult.error || billingAddressResult.error ||
    profileResult.error || eventsResult.error;
  if (relatedError) {
    return <OrderLoadError message={`Unable to load order details: ${relatedError.message}`} />;
  }

  const items = (itemsResult.data ?? []) as OrderItemRow[];
  const address = addressResult.data as OrderAddress | null;
  const billingAddress = billingAddressResult.data as OrderAddress | null;
  const profile = profileResult.data as CustomerProfile | null;
  const events = (eventsResult.data ?? []) as OrderEvent[];
  const actorIds = [...new Set(events.flatMap((event) => event.actor_id ? [event.actor_id] : []))];
  const eventActorsResult = actorIds.length
    ? await supabase.from('profiles').select('id, full_name, email').in('id', actorIds)
    : { data: [], error: null };
  if (eventActorsResult.error) {
    return <OrderLoadError message={`Unable to load order history: ${eventActorsResult.error.message}`} />;
  }
  const eventActors = new Map(
    ((eventActorsResult.data ?? []) as EventActor[]).map((actor) => [actor.id, actor])
  );
  const guestEmail = extractGuestEmail(order.notes);
  const paymentOptionLabel = extractPaymentOptionLabel(order.notes, order.payment_method);
  const paymentReference = extractPaymentReference(order.notes);
  const shippingInfo = extractOrderShippingInfo(order.notes);
  const customerName = address?.full_name || profile?.full_name || 'Customer';
  const customerEmail = profile?.email || guestEmail;
  const customerPhone = address?.phone || profile?.phone || '';
  const formattedShippingAddress = address
    ? [
        address.address_line1,
        address.address_line2,
        [address.city, address.state, address.postal_code].filter(Boolean).join(', '),
        address.country,
      ]
        .filter(Boolean)
        .join(', ')
    : '';
  const liveOrderForErp: LiveOrderForErp = {
    id: order.id,
    order_number: order.order_number,
    status: order.status as LiveOrderForErp['status'],
    payment_status: order.payment_status as LiveOrderForErp['payment_status'],
    payment_method: order.payment_method,
    payment_option_label: paymentOptionLabel,
    payment_reference: paymentReference,
    subtotal: Number(order.subtotal || 0),
    shipping_cost: Number(order.shipping_cost || 0),
    tax: Number(order.tax || 0),
    total: Number(order.total || 0),
    notes: order.notes || '',
    created_at: order.created_at,
    customer_name: customerName,
    customer_email: customerEmail || '',
    customer_phone: customerPhone,
    shipping_address: formattedShippingAddress,
    city: address?.city || '',
    state: address?.state || '',
    postal_code: address?.postal_code || '',
    items: items.map((item) => ({
      product_id: item.product_id,
      product_name: item.product_name,
      variant_name: item.variant_name,
      quantity: Number(item.quantity),
      unit_price: Number(item.unit_price),
      total_price: Number(item.total_price),
    })),
  };

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <Link href="/admin/orders" className="text-sm text-gray-600 hover:underline">
        ← Back to Orders
      </Link>

      <div className="mt-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Order {order.order_number}</h1>
          <p className="mt-1 text-sm text-gray-600">Placed {formatDate(order.created_at)}</p>
        </div>
        {order.archived_at ? (
          <span className="rounded-full bg-amber-50 px-3 py-2 text-sm font-medium text-amber-800">
            Archived {formatDate(order.archived_at)}
          </span>
        ) : (
          <OrderStatusForm
            orderId={order.id}
            status={order.status as OrderStatus}
            paymentStatus={order.payment_status}
          />
        )}
      </div>

      <OrderActionsBar
        orderId={order.id}
        orderNumber={order.order_number}
        status={order.status}
        archived={Boolean(order.archived_at)}
        labelData={{
          order_number: order.order_number,
          created_at: order.created_at,
          payment_option_label: paymentOptionLabel,
          payment_status: order.payment_status,
          total: Number(order.total || 0),
          customer_name: customerName,
          customer_phone: customerPhone,
          address_line1: address?.address_line1 || 'Address not provided',
          address_line2: address?.address_line2,
          city: address?.city || '',
          state: address?.state || '',
          postal_code: address?.postal_code || '',
          country: address?.country || 'India',
          items: items.map((item) => ({
            name: item.variant_name ? `${item.product_name} (${item.variant_name})` : item.product_name,
            quantity: Number(item.quantity),
          })),
        }}
      />

      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(260px,1fr)]">
        <section className="rounded-xl border border-gray-200 bg-white p-4 sm:p-6">
          <h2 className="text-lg font-semibold text-gray-900">Purchased items</h2>
          {items.length === 0 ? (
            <p className="mt-4 text-sm text-gray-600">No line items are recorded for this order.</p>
          ) : (
            <div className="mt-4 divide-y divide-gray-100">
              {items.map((item) => (
                <article key={item.id} className="flex flex-wrap items-start justify-between gap-3 py-4 first:pt-0 last:pb-0">
                  <div>
                    <h3 className="font-medium text-gray-900">{item.product_name}</h3>
                    {item.variant_name && (
                      <p className="mt-1 text-sm text-gray-600">{item.variant_name}</p>
                    )}
                    <p className="mt-1 text-sm text-gray-600">
                      {item.quantity} × {formatPrice(Number(item.unit_price))}
                    </p>
                  </div>
                  <p className="font-medium text-gray-900">{formatPrice(Number(item.total_price))}</p>
                </article>
              ))}
            </div>
          )}

          <dl className="mt-5 space-y-2 border-t border-gray-200 pt-4 text-sm">
            <MoneyRow label="Subtotal" amount={order.subtotal} />
            <MoneyRow label="Shipping / COD fee" amount={order.shipping_cost} />
            <MoneyRow label="Tax" amount={order.tax} />
            <div className="flex justify-between border-t border-gray-200 pt-3 text-base font-semibold text-gray-900">
              <dt>Order total</dt>
              <dd>{formatPrice(Number(order.total))}</dd>
            </div>
          </dl>
        </section>

        <div className="space-y-5">
          <section className="rounded-xl border border-gray-200 bg-white p-4 sm:p-6">
            <h2 className="text-lg font-semibold text-gray-900">Customer</h2>
            <dl className="mt-4 space-y-3 text-sm">
              <InfoRow label="Name" value={customerName} />
              <InfoRow label="Email" value={customerEmail || 'Not available'} />
              <InfoRow label="Phone" value={address?.phone || profile?.phone || 'Not available'} />
            </dl>
          </section>

          <section className="rounded-xl border border-gray-200 bg-white p-4 sm:p-6">
            <h2 className="text-lg font-semibold text-gray-900">Shipping address</h2>
            {address ? (
              <address className="mt-4 space-y-1 text-sm not-italic text-gray-700">
                <p>{address.full_name}</p>
                <p>{address.address_line1}</p>
                {address.address_line2 && <p>{address.address_line2}</p>}
                <p>
                  {[address.city, address.state, address.postal_code]
                    .filter(Boolean)
                    .join(', ')}
                </p>
                <p>{address.country}</p>
              </address>
            ) : (
              <p className="mt-4 text-sm text-gray-600">No shipping address is linked to this order.</p>
            )}
          </section>

          <OrderShippingForm
            orderId={order.id}
            initialInfo={shippingInfo}
            currentStatus={order.status}
            archived={Boolean(order.archived_at)}
          />

          <section className="rounded-xl border border-gray-200 bg-white p-4 sm:p-6">
            <h2 className="text-lg font-semibold text-gray-900">Billing address</h2>
            {billingAddress ? (
              <AddressBlock address={billingAddress} />
            ) : (
              <p className="mt-4 text-sm text-gray-600">No separate billing address is linked to this order.</p>
            )}
          </section>

          <section className="rounded-xl border border-gray-200 bg-white p-4 sm:p-6">
            <h2 className="text-lg font-semibold text-gray-900">Payment</h2>
            <dl className="mt-4 space-y-3 text-sm">
              <InfoRow label="Method" value={paymentOptionLabel} />
              <InfoRow label="Payment status" value={formatStatus(order.payment_status)} />
              {paymentReference && (
                <InfoRow label="Payment Ref / UTR" value={paymentReference} />
              )}
              {order.stripe_payment_intent_id && (
                <InfoRow label="Stripe reference" value={order.stripe_payment_intent_id} />
              )}
              {order.paypal_order_id && (
                <InfoRow label="PayPal reference" value={order.paypal_order_id} />
              )}
            </dl>
          </section>

          <OrderInvoicePanel order={liveOrderForErp} />

          <section className="rounded-xl border border-gray-200 bg-white p-4 sm:p-6">
            <h2 className="text-lg font-semibold text-gray-900">Order history</h2>
            {events.length ? (
              <ol className="mt-3 space-y-3">
                {events.map((event) => (
                  <li key={event.id} className="border-l-2 border-gray-200 pl-3">
                    <p className="text-sm font-medium text-gray-900">{describeEvent(event)}</p>
                    <p className="mt-1 text-xs text-gray-500">
                      {formatDate(event.created_at)}
                      {event.actor_id
                        ? ` · ${eventActors.get(event.actor_id)?.full_name || eventActors.get(event.actor_id)?.email || 'Administrator'}`
                        : ' · System'}
                    </p>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-3 text-sm text-gray-600">
                No status, payment, or archive history has been recorded for this order yet.
              </p>
            )}
            <p className="mt-2 text-xs text-gray-500">
              Last updated {formatDate(order.updated_at)}.
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}

function AddressBlock({ address }: { address: OrderAddress }) {
  return (
    <address className="mt-4 space-y-1 text-sm not-italic text-gray-700">
      <p>{address.full_name}</p>
      <p>{address.address_line1}</p>
      {address.address_line2 && <p>{address.address_line2}</p>}
      <p>{[address.city, address.state, address.postal_code].filter(Boolean).join(', ')}</p>
      <p>{address.country}</p>
      {address.phone && <p>{address.phone}</p>}
    </address>
  );
}

function describeEvent(event: OrderEvent) {
  switch (event.event_type) {
    case 'created':
      return `Order created · ${formatStatus(event.new_value || 'pending')}`;
    case 'status_changed':
      return `Order status: ${formatStatus(event.previous_value || 'unknown')} → ${formatStatus(event.new_value || 'unknown')}`;
    case 'payment_status_changed':
      return `Payment status: ${formatStatus(event.previous_value || 'unknown')} → ${formatStatus(event.new_value || 'unknown')}`;
    case 'archived':
      return 'Order archived; financial and fulfillment records retained';
  }
}

function MoneyRow({ label, amount }: { label: string; amount: number }) {
  return (
    <div className="flex justify-between gap-4 text-gray-600">
      <dt>{label}</dt>
      <dd>{formatPrice(Number(amount))}</dd>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-gray-500">{label}</dt>
      <dd className="break-all font-medium text-gray-900">{value}</dd>
    </div>
  );
}

function formatStatus(status: string) {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  }).format(new Date(value));
}

function OrderLoadError({ message }: { message: string }) {
  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <Link href="/admin/orders" className="text-sm text-gray-600 hover:underline">
        ← Back to Orders
      </Link>
      <p role="alert" className="mt-5 rounded-lg bg-red-50 p-4 text-sm text-red-700">{message}</p>
    </main>
  );
}
