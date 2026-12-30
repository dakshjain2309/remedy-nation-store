'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { formatPrice } from '@/lib/utils';
import Footer from '@/components/storefront/Footer';

type Receipt = {
  order_number: string;
  total: number;
  name: string;
  payment_method?: 'phonepe' | 'cod';
};

export default function CheckoutSuccessPage() {
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      try {
        const raw = sessionStorage.getItem('rn-last-confirmed-order');
        if (raw) setReceipt(JSON.parse(raw) as Receipt);
      } catch {
        // No local receipt available
      }
      setLoaded(true);
    });
    return () => window.cancelAnimationFrame(id);
  }, []);

  const method = receipt?.payment_method ?? 'cod';

  return (
    <>
      <main className="mx-auto max-w-2xl px-4 py-12 sm:py-16">
        {!loaded ? (
          <p className="text-center text-[#595e56]">Loading order confirmation…</p>
        ) : receipt ? (
          <div className="space-y-6 rounded-xl border border-[#e4dfd3] bg-white/90 p-6 sm:p-8">
            <div className="text-center">
              <h1 className="font-display text-3xl font-semibold text-[#1c4532]">
                Order confirmed!
              </h1>
              <p className="mt-2 text-sm text-[#464b44]">
                Thank you, <span className="font-medium text-[#1d211d]">{receipt.name}</span>.{' '}
                {method === 'phonepe'
                  ? 'Your order has been placed and is awaiting PhonePe payment confirmation.'
                  : 'Your cash-on-delivery order has been saved.'}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4 rounded-lg border border-[#e4dfd3] bg-[#faf8f4] p-4 text-sm">
              <div>
                <p className="text-xs uppercase tracking-wide text-[#7c7f77]">Order Number</p>
                <p className="font-mono-num mt-0.5 font-bold text-[#1d211d]">
                  {receipt.order_number}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs uppercase tracking-wide text-[#7c7f77]">
                  {method === 'cod' ? 'Payable on Delivery' : 'Total Order Amount'}
                </p>
                <p className="font-mono-num mt-0.5 text-lg font-bold text-[#1c4532]">
                  {formatPrice(receipt.total)}
                </p>
              </div>
            </div>

            <p className="text-center text-xs text-[#595e56]">
              Save your order number for reference.
            </p>

            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Link
                href="/account/orders"
                className="inline-flex min-h-10 items-center rounded-lg bg-[#1c4532] px-5 py-2 text-sm font-semibold text-[#faf8f4] hover:bg-[#153526]"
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
          </div>
        ) : (
          <div className="text-center">
            <p className="mb-6 text-[#595e56]">
              No order confirmation is available in this browser session.
            </p>
            <Link
              href="/"
              className="inline-flex min-h-10 items-center rounded-lg bg-[#1c4532] px-5 py-2 text-sm font-semibold text-[#faf8f4] hover:bg-[#153526]"
            >
              Back to store
            </Link>
          </div>
        )}
      </main>
      <Footer />
    </>
  );
}
