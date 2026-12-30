'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useCartStore } from '@/lib/store/cart';
import { formatPrice } from '@/lib/utils';
import Footer from '@/components/storefront/Footer';

type PaymentOption = 'phonepe' | 'cod';

export default function CheckoutPage() {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [loading, setLoading] = useState(false);
  const { items, getSubtotal, clearCart } = useCartStore();
  const [error, setError] = useState('');
  const [phonePeEnabled, setPhonePeEnabled] = useState(false);
  const [phonePeEnv, setPhonePeEnv] = useState<'sandbox' | 'production'>('sandbox');

  const [form, setForm] = useState({
    email: '',
    name: '',
    address: '',
    city: '',
    state: '',
    zip: '',
    phone: '',
    payment: 'cod' as PaymentOption,
  });

  useEffect(() => {
    const id = window.requestAnimationFrame(() => setMounted(true));
    return () => window.cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/store/payment-details', {
      signal: controller.signal,
      cache: 'no-store',
    })
      .then(async (res) =>
        res.ok
          ? ((await res.json()) as {
              phonepe_enabled?: boolean;
              phonepe_env?: 'sandbox' | 'production';
            })
          : null
      )
      .then((data) => {
        if (!data) return;
        const enabled = Boolean(data.phonepe_enabled);
        setPhonePeEnabled(enabled);
        setPhonePeEnv(data.phonepe_env === 'production' ? 'production' : 'sandbox');
        if (enabled) {
          setForm((prev) => ({ ...prev, payment: 'phonepe' }));
        }
      })
      .catch(() => {
        // Non-fatal: COD remains available.
      });
    return () => controller.abort();
  }, []);

  const subtotal = mounted ? getSubtotal() : 0;
  const shipping = 0;
  const codFee = form.payment === 'cod' ? 50 : 0;
  const total = subtotal + shipping + codFee;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError('');
    setLoading(true);
    try {
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer: {
            email: form.email.trim(),
            name: form.name.trim(),
            address: form.address.trim(),
            city: form.city.trim(),
            state: form.state.trim(),
            zip: form.zip.trim(),
            phone: form.phone.trim(),
            payment: form.payment,
          },
          items: items.map((item) => ({
            product_id: item.product.id,
            variant_id: item.variant?.id ?? null,
            quantity: item.quantity,
          })),
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.order_number) {
        throw new Error(result.error || 'Could not place order. Please try again.');
      }
      sessionStorage.setItem(
        'rn-last-confirmed-order',
        JSON.stringify({
          order_number: result.order_number,
          total: result.total,
          name: form.name.trim(),
          payment_method: result.payment_method || form.payment,
          phonepe_merchant_order_id: result.phonepe_merchant_order_id || null,
        })
      );

      if (form.payment === 'phonepe' && result.phonepe_merchant_order_id) {
        const initRes = await fetch('/api/checkout/phonepe/initiate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            order_number: result.order_number,
            merchant_order_id: result.phonepe_merchant_order_id,
          }),
        });
        const initData = (await initRes.json().catch(() => ({}))) as {
          redirectUrl?: string;
          error?: string;
        };
        if (!initRes.ok || !initData.redirectUrl) {
          throw new Error(
            initData.error ||
              'Order created, but PhonePe checkout could not start. Please try again from your orders.'
          );
        }
        const parsed = new URL(initData.redirectUrl);
        if (
          parsed.protocol !== 'https:' ||
          !(parsed.hostname === 'phonepe.com' || parsed.hostname.endsWith('.phonepe.com'))
        ) {
          throw new Error('Received an invalid PhonePe redirect address.');
        }
        clearCart();
        window.location.href = parsed.toString();
        return;
      }

      clearCart();
      router.push('/checkout/success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Order failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const isValid = Boolean(
    form.email &&
      form.name &&
      form.address &&
      form.city &&
      form.state &&
      form.zip &&
      form.phone &&
      items.length
  );

  if (!mounted) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-12 text-[#595e56]">
        <p>Loading checkout…</p>
      </main>
    );
  }

  if (items.length === 0) {
    return (
      <>
        <main className="mx-auto max-w-2xl px-4 py-16 text-center">
          <p className="mb-4 text-[#595e56]">Your cart is empty.</p>
          <Link
            href="/products"
            className="inline-flex min-h-10 items-center rounded-lg bg-[#1c4532] px-5 py-2 text-sm font-semibold text-[#faf8f4] hover:bg-[#153526]"
          >
            Browse products
          </Link>
        </main>
        <Footer />
      </>
    );
  }

  const inputClass =
    'w-full rounded-lg border border-[#e4dfd3] bg-white px-3.5 py-2.5 text-sm text-[#1d211d] placeholder:text-[#7c7f77] focus:border-[#1c4532] focus:outline-none';

  const submitLabel = loading
    ? form.payment === 'phonepe'
      ? 'Redirecting to PhonePe…'
      : 'Processing…'
    : form.payment === 'phonepe'
      ? `Pay ${formatPrice(total)} securely with PhonePe`
      : `Complete COD Order (${formatPrice(total)})`;

  return (
    <>
      <main className="mx-auto max-w-3xl px-4 py-8 sm:py-10">
        <h1 className="font-display mb-6 text-3xl font-semibold text-[#1c4532]">Checkout</h1>

        <form onSubmit={handleSubmit} className="space-y-8">
          {/* Contact */}
          <section className="rounded-xl border border-[#e4dfd3] bg-white/90 p-5 sm:p-6">
            <h2 className="mb-3 text-sm font-semibold text-[#1c4532]">Contact</h2>
            <input
              type="email"
              placeholder="Email address"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              required
              className={inputClass}
            />
          </section>

          {/* Shipping */}
          <section className="rounded-xl border border-[#e4dfd3] bg-white/90 p-5 sm:p-6">
            <h2 className="mb-3 text-sm font-semibold text-[#1c4532]">Shipping Address</h2>
            <div className="space-y-3">
              <input
                type="text"
                placeholder="Full name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
                className={inputClass}
              />
              <input
                type="text"
                placeholder="Street address, landmark"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                required
                className={inputClass}
              />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  placeholder="City"
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  required
                  className={inputClass}
                />
                <input
                  type="text"
                  placeholder="PIN code"
                  value={form.zip}
                  onChange={(e) => setForm({ ...form, zip: e.target.value })}
                  required
                  className={inputClass}
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  placeholder="State"
                  value={form.state}
                  onChange={(e) => setForm({ ...form, state: e.target.value })}
                  required
                  className={inputClass}
                />
                <input
                  type="tel"
                  placeholder="Phone number"
                  required
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className={inputClass}
                />
              </div>
            </div>
          </section>

          {/* Payment Options */}
          <section className="rounded-xl border border-[#e4dfd3] bg-white/90 p-5 sm:p-6">
            <h2 className="mb-3 text-sm font-semibold text-[#1c4532]">Payment Method</h2>

            <div className="space-y-3">
              {/* Option 1: PhonePe Payment Gateway */}
              <div
                className={`rounded-xl border p-4 transition ${
                  form.payment === 'phonepe'
                    ? 'border-[#1c4532] bg-[#edf3ef]/45'
                    : phonePeEnabled
                      ? 'border-[#e4dfd3] bg-white hover:border-[#b08941]'
                      : 'border-[#e4dfd3] bg-[#faf8f4] opacity-75'
                }`}
              >
                <label
                  className={`flex items-start gap-3 ${
                    phonePeEnabled ? 'cursor-pointer' : 'cursor-not-allowed'
                  }`}
                >
                  <input
                    type="radio"
                    name="payment"
                    value="phonepe"
                    disabled={!phonePeEnabled}
                    checked={form.payment === 'phonepe'}
                    onChange={() => setForm({ ...form, payment: 'phonepe' })}
                    className="mt-1 accent-[#1c4532]"
                  />
                  <div className="flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#1d211d]">
                        PhonePe Payment Gateway
                      </span>
                      {phonePeEnabled ? (
                        <span className="rounded bg-[#edf3ef] px-2 py-0.5 text-[11px] font-semibold text-[#1c4532]">
                          {phonePeEnv === 'sandbox' ? 'Test mode · No fee' : 'Instant · No fee'}
                        </span>
                      ) : (
                        <span className="text-[11px] font-medium text-[#7c7f77]">
                          Unavailable
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-[#595e56]">
                      {phonePeEnabled
                        ? 'Pay securely via UPI apps, debit/credit cards, or NetBanking with instant confirmation.'
                        : 'Temporarily unavailable — please choose Cash on Delivery.'}
                    </p>
                  </div>
                </label>
              </div>

              {/* Option 2: Cash on Delivery */}
              <div
                className={`rounded-xl border p-4 transition ${
                  form.payment === 'cod'
                    ? 'border-[#1c4532] bg-[#edf3ef]/45'
                    : 'border-[#e4dfd3] bg-white hover:border-[#b08941]'
                }`}
              >
                <label className="flex cursor-pointer items-start gap-3">
                  <input
                    type="radio"
                    name="payment"
                    value="cod"
                    checked={form.payment === 'cod'}
                    onChange={() => setForm({ ...form, payment: 'cod' })}
                    className="mt-1 accent-[#1c4532]"
                  />
                  <div className="flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#1d211d]">
                        Cash on Delivery (COD)
                      </span>
                      <span className="font-mono-num rounded bg-[#f5efe2] px-2 py-0.5 text-[11px] font-semibold text-[#8c6a2b]">
                        +₹50 fee
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#595e56]">
                      Pay cash to the courier when your order is delivered.
                    </p>
                  </div>
                </label>
              </div>
            </div>
          </section>

          {/* Summary */}
          <section className="rounded-xl border border-[#e4dfd3] bg-white/90 p-5 sm:p-6">
            <h2 className="mb-3 text-sm font-semibold text-[#1c4532]">Order Summary</h2>

            <div className="mb-4 space-y-2">
              {items.map((item) => (
                <div key={item.id} className="flex justify-between gap-4 text-sm">
                  <span className="text-[#464b44]">
                    {item.product.name} × {item.quantity}
                  </span>
                  <span className="font-mono-num shrink-0 font-medium text-[#1d211d]">
                    {formatPrice((item.variant?.price ?? item.product.price) * item.quantity)}
                  </span>
                </div>
              ))}
            </div>

            <div className="space-y-1.5 border-t border-[#e4dfd3] pt-3 text-sm">
              <div className="flex justify-between">
                <span className="text-[#595e56]">Subtotal</span>
                <span className="font-mono-num">{formatPrice(subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#595e56]">Shipping</span>
                <span className="font-medium text-[#1c4532]">
                  {shipping === 0 ? 'Free' : formatPrice(shipping)}
                </span>
              </div>
              {form.payment === 'cod' && (
                <div className="flex justify-between">
                  <span className="text-[#595e56]">COD fee</span>
                  <span className="font-mono-num">{formatPrice(codFee)}</span>
                </div>
              )}
            </div>

            <div className="mt-3 flex justify-between border-t border-[#e4dfd3] pt-3 text-lg font-bold text-[#1c4532]">
              <span>Total</span>
              <span className="font-mono-num">{formatPrice(total)}</span>
            </div>
          </section>

          {error && (
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </p>
          )}

          {/* Submit */}
          <button
            type="submit"
            disabled={!isValid || loading}
            className={`w-full rounded-lg py-3.5 text-sm font-semibold transition-all ${
              isValid && !loading
                ? 'cursor-pointer bg-[#1c4532] text-[#faf8f4] hover:bg-[#153526] active:scale-[0.99]'
                : 'cursor-not-allowed bg-[#e4dfd3] text-[#7c7f77]'
            }`}
          >
            {submitLabel}
          </button>

          <p className="text-center text-xs text-[#7c7f77]">
            By placing this order, you agree to our{' '}
            <Link href="/terms-conditions" className="underline hover:text-[#1c4532]">
              Terms &amp; Conditions
            </Link>
            .
          </p>
        </form>
      </main>
      <Footer />
    </>
  );
}
