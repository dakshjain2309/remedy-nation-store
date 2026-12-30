'use client';

import { useState, useEffect } from 'react';
import { useDemoShippingStore } from '@/lib/store/demo-shipping';
import { formatPrice } from '@/lib/utils';

const inputClass =
  'mt-1.5 block w-full rounded-lg border border-[#e5e5e0] bg-white px-3.5 py-2 text-[14px] text-[#171916] focus:border-[#1c4532] focus:outline-none focus:ring-2 focus:ring-[#1c4532]/20 dark:border-[#2a2f2c] dark:bg-[#111312] dark:text-[#f1f2ee] dark:focus:border-[#3d7a5c]';

export default function DashboardShippingPage() {
  const [mounted, setMounted] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const methods = useDemoShippingStore((state) => state.methods);
  const addMethod = useDemoShippingStore((state) => state.addMethod);
  const updateMethod = useDemoShippingStore((state) => state.updateMethod);
  const deleteMethod = useDemoShippingStore((state) => state.deleteMethod);

  const [form, setForm] = useState({
    name: '',
    description: '',
    price: '',
    estimatedDaysMin: '1',
    estimatedDaysMax: '5',
    isActive: true,
  });

  useEffect(() => {
    const id = window.requestAnimationFrame(() => setMounted(true));
    return () => window.cancelAnimationFrame(id);
  }, []);

  const handleOpenDialog = (methodId?: string) => {
    if (methodId) {
      const method = methods.find((m) => m.id === methodId);
      if (method) {
        setEditingId(methodId);
        setForm({
          name: method.name,
          description: method.description || '',
          price: method.price.toString(),
          estimatedDaysMin: method.estimated_days_min.toString(),
          estimatedDaysMax: method.estimated_days_max.toString(),
          isActive: method.is_active,
        });
      }
    } else {
      setEditingId(null);
      setForm({
        name: '',
        description: '',
        price: '',
        estimatedDaysMin: '1',
        estimatedDaysMax: '5',
        isActive: true,
      });
    }
    setDialogOpen(true);
  };

  const handleSave = () => {
    if (!form.name.trim()) return;
    const data = {
      name: form.name.trim(),
      description: form.description.trim() || null,
      price: parseFloat(form.price) || 0,
      estimated_days_min: parseInt(form.estimatedDaysMin, 10) || 1,
      estimated_days_max: parseInt(form.estimatedDaysMax, 10) || 5,
      is_active: form.isActive,
    };

    if (editingId) {
      updateMethod(editingId, data);
    } else {
      addMethod(data);
    }
    setDialogOpen(false);
    setEditingId(null);
  };

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#e5e5e0] pb-6 dark:border-[#2a2f2c]">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#171916] dark:text-[#f1f2ee]">
            Shipping methods
          </h1>
          <p className="mt-1.5 text-[14px] text-[#5c615a] dark:text-[#9aa097]">
            Configure delivery rates and estimated transit windows shown at checkout.
          </p>
        </div>
        <button
          type="button"
          onClick={() => handleOpenDialog()}
          className="inline-flex min-h-10 items-center rounded-lg bg-[#1c4532] px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#153526] dark:bg-[#3d7a5c] dark:hover:bg-[#4a8d6c] whitespace-nowrap shrink-0 cursor-pointer"
        >
          New method
        </button>
      </div>

      <div className="mt-6 overflow-hidden rounded-xl border border-[#e5e5e0] bg-white dark:border-[#2a2f2c] dark:bg-[#181b19]">
        {!mounted ? (
          <div className="px-6 py-12 text-center text-[14px] text-[#5c615a] dark:text-[#9aa097]">
            Loading shipping methods...
          </div>
        ) : methods.length === 0 ? (
          <div className="px-6 py-16 text-center text-[14px] text-[#5c615a] dark:text-[#9aa097]">
            No shipping methods configured yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#e5e5e0] text-[12px] font-medium text-[#5c615a] dark:border-[#2a2f2c] dark:text-[#9aa097]">
                  <th className="px-6 py-3">Method</th>
                  <th className="px-6 py-3">Description</th>
                  <th className="px-6 py-3 text-right">Rate</th>
                  <th className="px-6 py-3">Delivery</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5e5e0] text-[14px] dark:divide-[#2a2f2c]">
                {methods.map((method) => (
                  <tr key={method.id} className="h-14 hover:bg-[#f6f6f4] dark:hover:bg-[#212522]">
                    <td className="px-6 py-3 font-medium text-[#171916] dark:text-[#f1f2ee]">
                      {method.name}
                    </td>
                    <td className="px-6 py-3 text-[13px] text-[#5c615a] dark:text-[#9aa097]">
                      {method.description || '—'}
                    </td>
                    <td className="px-6 py-3 text-right font-mono-num text-[13px] font-semibold text-[#171916] dark:text-[#f1f2ee]">
                      {formatPrice(method.price)}
                    </td>
                    <td className="px-6 py-3 font-mono-num text-[13px] text-[#5c615a] dark:text-[#9aa097]">
                      {method.estimated_days_min}–{method.estimated_days_max} days
                    </td>
                    <td
                      className={`px-6 py-3 text-[13px] font-medium ${
                        method.is_active
                          ? 'text-[#15803d] dark:text-[#4ade80]'
                          : 'text-[#5c615a] dark:text-[#9aa097]'
                      }`}
                    >
                      {method.is_active ? 'Active' : 'Inactive'}
                    </td>
                    <td className="px-6 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleOpenDialog(method.id)}
                        className="mr-4 text-[13px] font-semibold text-[#1c4532] hover:underline dark:text-[#7bc49f] cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteMethod(method.id)}
                        className="text-[13px] font-medium text-[#b91c1c] hover:underline dark:text-[#f87171] cursor-pointer"
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {dialogOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md overflow-hidden rounded-xl border border-[#e5e5e0] bg-white dark:border-[#2a2f2c] dark:bg-[#181b19]">
            <div className="border-b border-[#e5e5e0] px-6 py-4 dark:border-[#2a2f2c]">
              <h2 className="text-[16px] font-semibold text-[#171916] dark:text-[#f1f2ee]">
                {editingId ? 'Edit shipping method' : 'New shipping method'}
              </h2>
            </div>
            <div className="space-y-4 p-6">
              <div>
                <label className="block text-[13px] font-medium text-[#171916] dark:text-[#f1f2ee]">
                  Name *
                </label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-[13px] font-medium text-[#171916] dark:text-[#f1f2ee]">
                  Description
                </label>
                <input
                  type="text"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className={inputClass}
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-[13px] font-medium text-[#171916] dark:text-[#f1f2ee]">
                    Rate
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: e.target.value })}
                    className={`${inputClass} font-mono-num`}
                  />
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-[#171916] dark:text-[#f1f2ee]">
                    Min days
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={form.estimatedDaysMin}
                    onChange={(e) => setForm({ ...form, estimatedDaysMin: e.target.value })}
                    className={`${inputClass} font-mono-num`}
                  />
                </div>
                <div>
                  <label className="block text-[13px] font-medium text-[#171916] dark:text-[#f1f2ee]">
                    Max days
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={form.estimatedDaysMax}
                    onChange={(e) => setForm({ ...form, estimatedDaysMax: e.target.value })}
                    className={`${inputClass} font-mono-num`}
                  />
                </div>
              </div>
              <label className="flex cursor-pointer items-center gap-2.5 text-[14px] text-[#171916] dark:text-[#f1f2ee]">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                  className="h-4 w-4 accent-[#1c4532]"
                />
                <span>Active at checkout</span>
              </label>
            </div>
            <div className="flex justify-end gap-3 border-t border-[#e5e5e0] px-6 py-4 dark:border-[#2a2f2c]">
              <button
                type="button"
                onClick={() => setDialogOpen(false)}
                className="min-h-9 rounded-lg border border-[#e5e5e0] bg-white px-4 py-1.5 text-[13px] font-medium text-[#171916] hover:bg-[#efefeb] dark:border-[#2a2f2c] dark:bg-[#181b19] dark:text-[#f1f2ee] dark:hover:bg-[#212522] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="min-h-9 rounded-lg bg-[#1c4532] px-4 py-1.5 text-[13px] font-semibold text-white hover:bg-[#153526] dark:bg-[#3d7a5c] dark:hover:bg-[#4a8d6c] cursor-pointer"
              >
                Save method
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
