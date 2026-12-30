'use client';

import { useState, useEffect } from 'react';
import { useDemoSettingsStore } from '@/lib/store/demo-settings';

const inputClass =
  'mt-1.5 block w-full rounded-lg border border-[#e5e5e0] bg-white px-3.5 py-2 text-[14px] text-[#171916] focus:border-[#1c4532] focus:outline-none focus:ring-2 focus:ring-[#1c4532]/20 dark:border-[#2a2f2c] dark:bg-[#111312] dark:text-[#f1f2ee] dark:focus:border-[#3d7a5c]';

export default function DashboardSettingsPage() {
  const [saved, setSaved] = useState(false);

  const store = useDemoSettingsStore((state) => state.store);
  const payments = useDemoSettingsStore((state) => state.payments);
  const updateStoreSettings = useDemoSettingsStore((state) => state.updateStoreSettings);
  const updatePaymentSettings = useDemoSettingsStore((state) => state.updatePaymentSettings);

  const [storeForm, setStoreForm] = useState(store);
  const [paymentForm, setPaymentForm] = useState(payments);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      setStoreForm(store);
      setPaymentForm(payments);
    });
    return () => window.cancelAnimationFrame(id);
  }, [store, payments]);

  const handleSave = () => {
    updateStoreSettings(storeForm);
    updatePaymentSettings(paymentForm);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2400);
  };

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#e5e5e0] pb-6 dark:border-[#2a2f2c]">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#171916] dark:text-[#f1f2ee]">
            Settings
          </h1>
          <p className="mt-1.5 text-[14px] text-[#5c615a] dark:text-[#9aa097]">
            Configure store defaults, tax rate, and supported checkout payment options.
          </p>
        </div>
        {saved && (
          <p role="status" className="text-[13px] font-semibold text-[#15803d] dark:text-[#4ade80]">
            Settings saved
          </p>
        )}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="space-y-4 rounded-xl border border-[#e5e5e0] bg-white p-6 dark:border-[#2a2f2c] dark:bg-[#181b19]">
          <h2 className="text-[16px] font-semibold text-[#171916] dark:text-[#f1f2ee]">
            Store information
          </h2>
          <div>
            <label className="block text-[13px] font-medium text-[#171916] dark:text-[#f1f2ee]">
              Store name
            </label>
            <input
              type="text"
              value={storeForm.name}
              onChange={(e) => setStoreForm({ ...storeForm, name: e.target.value })}
              className={inputClass}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-[13px] font-medium text-[#171916] dark:text-[#f1f2ee]">
                Currency code
              </label>
              <input
                type="text"
                value={storeForm.currency}
                onChange={(e) => setStoreForm({ ...storeForm, currency: e.target.value })}
                className={`${inputClass} font-mono-num`}
              />
            </div>
            <div>
              <label className="block text-[13px] font-medium text-[#171916] dark:text-[#f1f2ee]">
                Currency symbol
              </label>
              <input
                type="text"
                value={storeForm.currencySymbol}
                onChange={(e) => setStoreForm({ ...storeForm, currencySymbol: e.target.value })}
                className={inputClass}
              />
            </div>
          </div>
        </section>

        <section className="space-y-4 rounded-xl border border-[#e5e5e0] bg-white p-6 dark:border-[#2a2f2c] dark:bg-[#181b19]">
          <h2 className="text-[16px] font-semibold text-[#171916] dark:text-[#f1f2ee]">
            Tax & shipping
          </h2>
          <div>
            <label className="block text-[13px] font-medium text-[#171916] dark:text-[#f1f2ee]">
              Tax rate (%)
            </label>
            <input
              type="number"
              min="0"
              max="100"
              value={storeForm.taxRate}
              onChange={(e) =>
                setStoreForm({ ...storeForm, taxRate: parseFloat(e.target.value) || 0 })
              }
              className={`${inputClass} font-mono-num`}
            />
          </div>
          <div>
            <label className="block text-[13px] font-medium text-[#171916] dark:text-[#f1f2ee]">
              Free shipping threshold
            </label>
            <input
              type="number"
              min="0"
              value={storeForm.freeShippingThreshold || ''}
              onChange={(e) =>
                setStoreForm({
                  ...storeForm,
                  freeShippingThreshold: e.target.value ? parseFloat(e.target.value) : null,
                })
              }
              placeholder="Optional"
              className={`${inputClass} font-mono-num`}
            />
          </div>
        </section>

        <section className="rounded-xl border border-[#e5e5e0] bg-white p-6 dark:border-[#2a2f2c] dark:bg-[#181b19] lg:col-span-2">
          <h2 className="text-[16px] font-semibold text-[#171916] dark:text-[#f1f2ee]">
            Payment methods
          </h2>
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
            {[
              { key: 'stripe' as const, title: 'Stripe', description: 'Card payments via Stripe Checkout' },
              { key: 'paypal' as const, title: 'PayPal', description: 'Wallet payments via PayPal' },
              { key: 'cod' as const, title: 'Cash on Delivery', description: 'Collect payment on delivery' },
            ].map((option) => (
              <label
                key={option.key}
                className="flex cursor-pointer items-start gap-3 rounded-lg border border-[#e5e5e0] p-4 transition-colors hover:bg-[#f6f6f4] dark:border-[#2a2f2c] dark:hover:bg-[#212522]"
              >
                <input
                  type="checkbox"
                  checked={paymentForm[option.key]}
                  onChange={(e) =>
                    setPaymentForm({ ...paymentForm, [option.key]: e.target.checked })
                  }
                  className="mt-0.5 h-4 w-4 accent-[#1c4532]"
                />
                <span>
                  <span className="block text-[14px] font-medium text-[#171916] dark:text-[#f1f2ee]">
                    {option.title}
                  </span>
                  <span className="mt-0.5 block text-[12px] text-[#5c615a] dark:text-[#9aa097]">
                    {option.description}
                  </span>
                </span>
              </label>
            ))}
          </div>
        </section>
      </div>

      <div className="mt-6 flex justify-end">
        <button
          type="button"
          onClick={handleSave}
          className="min-h-10 rounded-lg bg-[#1c4532] px-6 py-2 text-[14px] font-semibold text-white transition-colors hover:bg-[#153526] dark:bg-[#3d7a5c] dark:hover:bg-[#4a8d6c] cursor-pointer"
        >
          Save settings
        </button>
      </div>
    </main>
  );
}
