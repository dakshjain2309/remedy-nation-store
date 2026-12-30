'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { formatPrice } from '@/lib/utils';
import { useCartStore } from '@/lib/store/cart';
import Footer from '@/components/storefront/Footer';

type StatusResponse = {
  order_number: string;
  merchant_order_id: string;
  total: number;
  state: string;
  payment_status: string;
  transaction_id: string | null;
  payment_mode: string | null;
  error?: string;
};

function PhonePeReturnContent() {
  const searchParams = useSearchParams();
  const clearCart = useCartStore((s) => s.clearCart);
  const merchantOrderId = searchParams.get('merchantOrderId') || '';

  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<StatusResponse | null>(null);
  const [error, setError] = useState('');
  const [retrying, setRetrying] = useState(false);

  const checkStatus = async () => {
    if (!merchantOrderId) {
      setError('Missing payment reference. Please check your order history.');
      setLoading(false);
      return null;
    }

    try {
      const res = await fetch(
        `/api/checkout/phonepe/status?merchantOrderId=${encodeURIComponent(merchantOrderId)}`,
        { cache: 'no-store' }
      );
      const data = (await res.json().catch(() => null)) as StatusResponse | null;
      if (!res.ok || !data || data.error) {
        setError(data?.error || 'Could not verify your PhonePe payment right now.');
        setLoading(false);
        return null;
      }
      setError('');
      setStatus(data);
      setLoading(false);
      if (data.state === 'COMPLETED' || data.payment_status === 'paid') {
        clearCart();
      }
      return data;
    } catch {
      setError('Network error while checking payment status. Please refresh in a moment.');
      setLoading(false);
      return null;
    }
  };

  useEffect(() => {
    let active = true;
    let timer: number | undefined;

    const run = async () => {
      const first = await checkStatus();
      if (!active || !first) return;
      if (first.state === 'PENDING') {
        timer = window.setTimeout(() => {
          if (active) void checkStatus();
        }, 3500);
      }
    };

    void run();
    return () => {
      active = false;
      if (timer) window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [merchantOrderId]);

  const handleRetryPayment = async () => {
    if (!status?.order_number || !merchantOrderId || retrying) return;
    setRetrying(true);
    setError('');
    try {
      const res = await fetch('/api/checkout/phonepe/initiate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          order_number: status.order_number,
          merchant_order_id: merchantOrderId,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        redirectUrl?: string;
        error?: string;
      };
      if (!res.ok || !data.redirectUrl) {
        throw new Error(data.error || 'Could not restart PhonePe payment.');
      }
      const parsed = new URL(data.redirectUrl);
      if (
        parsed.protocol !== 'https:' ||
        !(parsed.hostname === 'phonepe.com' || parsed.hostname.endsWith('.phonepe.com'))
      ) {
        throw new Error('Received an invalid PhonePe redirect address.');
      }
      window.location.href = parsed.toString();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to restart payment.');
      setRetrying(false);
    }
  };

  const isPaid = status?.state === 'COMPLETED' || status?.payment_status === 'paid';
  const isFailed = status?.state === 'FAILED' || status?.payment_status === 'failed';
  const isMismatch = status?.state === 'AMOUNT_MISMATCH';

  return (
    <main className="mx-auto max-w-xl px-4 py-12 sm:py-16">
      <div className="space-y-6 rounded-xl border border-[#e4dfd3] bg-white/90 p-6 sm:p-8 text-center">
        {loading ? (
          <>
            <h1 className="font-display text-2xl font-semibold text-[#1c4532]">
              Confirming your payment…
            </h1>
            <p className="text-sm text-[#595e56]">
              Please wait while we verify your PhonePe transaction securely.
            </p>
          </>
        ) : error && !status ? (
          <>
            <h1 className="font-display text-2xl font-semibold text-[#b91c1c]">
              Payment check incomplete
            </h1>
            <p className="text-sm text-[#595e56]">{error}</p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setLoading(true);
                  void checkStatus();
                }}
                className="min-h-10 cursor-pointer rounded-lg bg-[#1c4532] px-5 py-2 text-sm font-semibold text-[#faf8f4] hover:bg-[#153526]"
              >
                Check again
              </button>
              <Link
                href="/account/orders"
                className="inline-flex min-h-10 items-center rounded-lg border border-[#e4dfd3] bg-[#faf8f4] px-5 py-2 text-sm font-medium text-[#1d211d] hover:bg-[#f2ede3]"
              >
                View My Orders
              </Link>
            </div>
          </>
        ) : isPaid ? (
          <>
            <h1 className="font-display text-3xl font-semibold text-[#1c4532]">
              Payment successful!
            </h1>
            <p className="text-sm text-[#464b44]">
              Your PhonePe payment has been confirmed and your order is now being prepared.
            </p>
          </>
        ) : isMismatch ? (
          <>
            <h1 className="font-display text-2xl font-semibold text-[#92400e]">
              Payment needs manual review
            </h1>
            <p className="text-sm text-[#595e56]">
              We received a payment update, but the amount did not match your order total. Our team will verify it shortly.
            </p>
          </>
        ) : isFailed ? (
          <>
            <h1 className="font-display text-3xl font-semibold text-[#b91c1c]">
              Payment was not completed
            </h1>
            <p className="text-sm text-[#595e56]">
              No payment was confirmed for this order. You can retry with PhonePe below.
            </p>
          </>
        ) : (
          <>
            <h1 className="font-display text-2xl font-semibold text-[#92400e]">
              Payment is pending
            </h1>
            <p className="text-sm text-[#595e56]">
              PhonePe is still confirming your payment. Check again in a few seconds.
            </p>
          </>
        )}

        {status && (
          <div className="grid grid-cols-2 gap-4 rounded-lg border border-[#e4dfd3] bg-[#faf8f4] p-4 text-left text-sm">
            <div>
              <p className="text-xs uppercase tracking-wide text-[#7c7f77]">Order Number</p>
              <p className="font-mono-num mt-0.5 font-bold text-[#1d211d]">
                {status.order_number}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs uppercase tracking-wide text-[#7c7f77]">Order Total</p>
              <p className="font-mono-num mt-0.5 font-bold text-[#1c4532]">
                {formatPrice(status.total)}
              </p>
            </div>
            {status.transaction_id && (
              <div className="col-span-2 border-t border-[#e4dfd3] pt-2.5">
                <p className="text-xs uppercase tracking-wide text-[#7c7f77]">
                  Transaction Reference
                </p>
                <p className="font-mono-num mt-0.5 text-xs font-medium text-[#1d211d]">
                  {status.transaction_id}
                </p>
              </div>
            )}
          </div>
        )}

        {error && status && (
          <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
            {error}
          </p>
        )}

        {!loading && status && (
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            {!isPaid && !isMismatch && (
              <>
                <button
                  type="button"
                  onClick={() => void handleRetryPayment()}
                  disabled={retrying}
                  className="min-h-10 cursor-pointer rounded-lg bg-[#1c4532] px-5 py-2 text-sm font-semibold text-[#faf8f4] hover:bg-[#153526] disabled:opacity-60"
                >
                  {retrying ? 'Opening PhonePe…' : 'Retry PhonePe payment'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLoading(true);
                    void checkStatus();
                  }}
                  className="min-h-10 cursor-pointer rounded-lg border border-[#e4dfd3] bg-white px-5 py-2 text-sm font-medium text-[#1d211d] hover:bg-[#f2ede3]"
                >
                  Refresh status
                </button>
              </>
            )}
            <Link
              href="/account/orders"
              className={`inline-flex min-h-10 items-center rounded-lg px-5 py-2 text-sm font-semibold ${
                isPaid
                  ? 'bg-[#1c4532] text-[#faf8f4] hover:bg-[#153526]'
                  : 'border border-[#e4dfd3] bg-[#faf8f4] text-[#1d211d] hover:bg-[#f2ede3]'
              }`}
            >
              View My Orders
            </Link>
            <Link
              href="/"
              className="inline-flex min-h-10 items-center rounded-lg border border-[#e4dfd3] bg-[#faf8f4] px-5 py-2 text-sm font-medium text-[#1d211d] hover:bg-[#f2ede3]"
            >
              Back to store
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}

export default function PhonePeReturnPage() {
  return (
    <>
      <Suspense
        fallback={
          <main className="mx-auto max-w-xl px-4 py-16 text-center text-[#595e56]">
            Loading payment status…
          </main>
        }
      >
        <PhonePeReturnContent />
      </Suspense>
      <Footer />
    </>
  );
}
