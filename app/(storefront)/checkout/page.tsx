'use client';

import Script from 'next/script';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useCartStore } from '@/lib/store/cart';
import { formatPrice } from '@/lib/utils';
import {
  calculateCheckoutTotals,
  validateCheckoutCustomer,
  type CheckoutPaymentMethod,
} from '@/lib/checkout/policy';

type RazorpaySuccessResponse = {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
};

type RazorpayOptions = {
  key: string;
  amount: number;
  currency: 'INR';
  name: string;
  description: string;
  order_id: string;
  prefill: { name: string; email: string; contact: string };
  handler: (response: RazorpaySuccessResponse) => void;
  modal: { ondismiss: () => void };
};

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => {
      open: () => void;
      on: (event: 'payment.failed', handler: (response: { error?: { description?: string } }) => void) => void;
    };
  }
}

interface CheckoutForm {
  email: string;
  name: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  phone: string;
  notes: string;
}

async function getCheckoutIdentity(fingerprint: string) {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(fingerprint)
  );
  const fingerprintHash = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0')
  ).join('');
  const storageKey = `rn-checkout-${fingerprintHash}`;
  let requestId = sessionStorage.getItem(`${storageKey}-request`);
  let confirmationToken = sessionStorage.getItem(`${storageKey}-token`);
  if (!requestId || !confirmationToken) {
    requestId = crypto.randomUUID();
    confirmationToken = Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) =>
      byte.toString(16).padStart(2, '0')
    ).join('');
    sessionStorage.setItem(`${storageKey}-request`, requestId);
    sessionStorage.setItem(`${storageKey}-token`, confirmationToken);
  }
  return { requestId, confirmationToken, storageKey };
}

export default function CheckoutPage() {
  const router = useRouter();
  const { items, getSubtotal, clearCart } = useCartStore();
  const [loading, setLoading] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<CheckoutPaymentMethod>('cod');
  const [error, setError] = useState('');
  const [form, setForm] = useState<CheckoutForm>({
    email: '',
    name: '',
    address: '',
    city: '',
    state: '',
    zip: '',
    phone: '',
    notes: '',
  });

  const subtotal = getSubtotal();
  const totals = calculateCheckoutTotals(subtotal, paymentMethod);
  const customerValidation = validateCheckoutCustomer(form);
  const isValid = Boolean(customerValidation.customer && items.length > 0);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (loading) return;
    setError('');

    const validation = validateCheckoutCustomer(form);
    if (!validation.customer) {
      setError(validation.error || 'Check your checkout details.');
      return;
    }

    setLoading(true);
    let storageKey: string | null = null;
    try {
      const requestItems = items.map((item) => ({
        product_id: item.product.id,
        variant_id: item.variant?.id ?? null,
        quantity: item.quantity,
      }));
      const fingerprint = JSON.stringify({
        paymentMethod,
        customer: validation.customer,
        items: requestItems,
      });
      const identity = await getCheckoutIdentity(fingerprint);
      storageKey = identity.storageKey;

      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer: validation.customer,
          items: requestItems,
          payment_method: paymentMethod,
          checkout_request_id: identity.requestId,
          confirmation_token: identity.confirmationToken,
        }),
      });
      const result: unknown = await response.json();
      if (!response.ok || typeof result !== 'object' || result === null) {
        const message = typeof result === 'object' && result !== null &&
          'error' in result && typeof result.error === 'string'
          ? result.error
          : 'Unable to place your order. Please try again.';
        throw new Error(message);
      }

      const order = result as Record<string, unknown>;
      if (typeof order.order_id !== 'string') {
        throw new Error('The order service returned an invalid response.');
      }

      if (paymentMethod === 'cod') {
        sessionStorage.removeItem(`${storageKey}-request`);
        sessionStorage.removeItem(`${storageKey}-token`);
        clearCart();
        router.push(`/checkout/success?orderId=${encodeURIComponent(order.order_id)}`);
        return;
      }

      if (order.payment_status === 'paid') {
        sessionStorage.removeItem(`${storageKey}-request`);
        sessionStorage.removeItem(`${storageKey}-token`);
        clearCart();
        router.push(`/checkout/success?orderId=${encodeURIComponent(order.order_id)}`);
        return;
      }

      if (typeof order.razorpay_order_id !== 'string' ||
          typeof order.key_id !== 'string' ||
          typeof order.amount !== 'number' || order.currency !== 'INR') {
        throw new Error('Online payment could not be started.');
      }
      if (!window.Razorpay) {
        throw new Error('Secure payment checkout is still loading. Please try again.');
      }

      const checkout = new window.Razorpay({
        key: order.key_id,
        amount: order.amount,
        currency: 'INR',
        name: 'Remedy Nation',
        description: `Order ${String(order.order_number ?? '')}`,
        order_id: order.razorpay_order_id,
        prefill: {
          name: validation.customer.name,
          email: validation.customer.email,
          contact: `+91${validation.customer.phone}`,
        },
        handler: async (paymentResponse) => {
          try {
            const verifyResponse = await fetch('/api/checkout/razorpay/verify', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                order_id: order.order_id,
                ...paymentResponse,
              }),
            });
            const verifyResult: unknown = await verifyResponse.json();
            if (verifyResponse.ok && typeof verifyResult === 'object' && verifyResult !== null &&
                'status' in verifyResult && verifyResult.status === 'paid') {
              sessionStorage.removeItem(`${storageKey}-request`);
              sessionStorage.removeItem(`${storageKey}-token`);
              clearCart();
              router.push(`/checkout/success?orderId=${encodeURIComponent(order.order_id as string)}`);
              return;
            }
            if (verifyResponse.status === 202) {
              setError('Payment is being verified. Keep this page open or check your order status shortly.');
            } else {
              const verifyError = typeof verifyResult === 'object' && verifyResult !== null &&
                'error' in verifyResult && typeof verifyResult.error === 'string'
                ? verifyResult.error
                : 'Payment verification is still pending.';
              setError(verifyError);
            }
          } catch {
            setError('Payment was submitted, but confirmation is delayed. Your order status will update after verification.');
          } finally {
            setLoading(false);
          }
        },
        modal: {
          ondismiss: () => setLoading(false),
        },
      });
      checkout.on('payment.failed', (failure) => {
        setError(failure.error?.description || 'Payment failed. You can retry securely.');
        setLoading(false);
      });
      checkout.open();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Order failed. Please try again.');
      setLoading(false);
    }
  };

  if (items.length === 0) {
    return (
      <main className="max-w-2xl mx-auto px-4 py-8">
        <div className="text-center py-12">
          <p className="text-gray-500 mb-4">Your cart is empty</p>
          <Link href="/" className="text-blue-600 hover:underline">Back to store</Link>
        </div>
      </main>
    );
  }

  return (
    <>
      <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="lazyOnload" />
      <main className="max-w-2xl mx-auto px-4 py-8">
        <h1 className="text-xl font-semibold text-gray-900 mb-6">Checkout</h1>
        <form onSubmit={handleSubmit} className="space-y-6">
          <section>
            <h2 className="text-sm font-medium text-gray-700 mb-3">Contact</h2>
            <label className="sr-only" htmlFor="checkout-email">Email</label>
            <input
              id="checkout-email"
              type="email"
              autoComplete="email"
              placeholder="Email"
              value={form.email}
              onChange={(event) => setForm({ ...form, email: event.target.value })}
              required
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
            />
          </section>

          <section>
            <h2 className="text-sm font-medium text-gray-700 mb-3">Delivery address</h2>
            <div className="space-y-3">
              <input
                type="text"
                placeholder="Full name"
                autoComplete="name"
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
                required
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
              />
              <input
                type="text"
                placeholder="Address"
                autoComplete="street-address"
                value={form.address}
                onChange={(event) => setForm({ ...form, address: event.target.value })}
                required
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="City"
                  autoComplete="address-level2"
                  value={form.city}
                  onChange={(event) => setForm({ ...form, city: event.target.value })}
                  required
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
                />
                <input
                  type="text"
                  placeholder="PIN code"
                  autoComplete="postal-code"
                  inputMode="numeric"
                  pattern="[1-9][0-9]{5}"
                  value={form.zip}
                  onChange={(event) => setForm({ ...form, zip: event.target.value })}
                  required
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
                />
              </div>
              <input
                type="text"
                placeholder="State"
                autoComplete="address-level1"
                value={form.state}
                onChange={(event) => setForm({ ...form, state: event.target.value })}
                required
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
              />
              <input
                type="tel"
                placeholder="10-digit Indian mobile number"
                autoComplete="tel-national"
                inputMode="tel"
                value={form.phone}
                onChange={(event) => setForm({ ...form, phone: event.target.value })}
                required
                className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
              />
              <label className="block">
                <span className="text-sm text-gray-600">Order notes (optional)</span>
                <textarea
                  maxLength={1000}
                  value={form.notes}
                  onChange={(event) => setForm({ ...form, notes: event.target.value })}
                  className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm"
                  rows={3}
                />
              </label>
            </div>
          </section>

          <section>
            <h2 className="text-sm font-medium text-gray-700 mb-3">Payment</h2>
            <div className="space-y-3">
              <label className="flex items-center p-3 border border-gray-200 rounded-lg cursor-pointer">
                <input
                  type="radio"
                  name="payment"
                  value="cod"
                  checked={paymentMethod === 'cod'}
                  onChange={() => setPaymentMethod('cod')}
                  className="mr-3"
                />
                <span className="text-sm">Cash on Delivery (₹50 fee)</span>
              </label>
              <label className="flex items-center p-3 border border-gray-200 rounded-lg cursor-pointer">
                <input
                  type="radio"
                  name="payment"
                  value="razorpay"
                  checked={paymentMethod === 'razorpay'}
                  onChange={() => setPaymentMethod('razorpay')}
                  className="mr-3"
                />
                <span className="text-sm">Pay online securely with Razorpay</span>
              </label>
            </div>
          </section>

          <section className="border-t border-gray-100 pt-6">
            <h2 className="text-sm font-medium text-gray-700 mb-3">Summary</h2>
            <div className="space-y-2 mb-4">
              {items.map((item) => (
                <div key={item.id} className="flex justify-between gap-4 text-sm">
                  <span className="text-gray-600">
                    {item.product.name}{item.variant ? ` - ${item.variant.name}` : ''} × {item.quantity}
                  </span>
                  <span>{formatPrice((item.variant?.price ?? item.product.price) * item.quantity)}</span>
                </div>
              ))}
            </div>
            <div className="space-y-1 text-sm border-t border-gray-100 pt-3">
              <div className="flex justify-between"><span className="text-gray-500">Subtotal</span><span>{formatPrice(subtotal)}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Shipping</span><span>{totals.shipping === 0 ? 'Free' : formatPrice(totals.shipping)}</span></div>
              {totals.codFee > 0 && (
                <div className="flex justify-between"><span className="text-gray-500">COD fee</span><span>{formatPrice(totals.codFee)}</span></div>
              )}
            </div>
            <div className="flex justify-between font-semibold text-lg mt-3 pt-3 border-t border-gray-200">
              <span>Total</span><span>{formatPrice(totals.total)}</span>
            </div>
            <p className="mt-2 text-xs text-gray-500">
              Final price and stock are verified securely before order creation.
            </p>
          </section>

          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <button
            type="submit"
            disabled={!isValid || loading}
            className={`w-full py-3 rounded-lg font-medium text-sm transition-all ${
              isValid && !loading
                ? 'bg-black text-white hover:bg-gray-800 active:scale-[0.99]'
                : 'bg-gray-100 text-gray-400 cursor-not-allowed'
            }`}
          >
            {loading ? 'Processing...' : paymentMethod === 'cod' ? 'Place COD order' : 'Continue to payment'}
          </button>
          <p className="text-xs text-center text-gray-400">
            By placing your order you agree to our terms and conditions.
          </p>
        </form>
      </main>
    </>
  );
}
