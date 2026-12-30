'use client';

import { useState, useTransition } from 'react';
import {
  deleteProductVariant,
  saveProductVariant,
} from '@/app/admin/products/actions';

export interface AdminVariantRow {
  id: string;
  product_id: string;
  name: string;
  sku: string | null;
  price: number | null;
  stock_quantity: number;
  attributes: Record<string, string>;
  is_active: boolean;
}

export default function ProductVariantsModal({
  productId,
  productName,
  basePrice,
  initialVariants,
  onClose,
  onChanged,
}: {
  productId: string;
  productName: string;
  basePrice: number;
  initialVariants: AdminVariantRow[];
  onClose: () => void;
  onChanged: (nextVariants: AdminVariantRow[]) => void;
}) {
  const [variants, setVariants] = useState<AdminVariantRow[]>(initialVariants);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [price, setPrice] = useState(String(basePrice));
  const [stock, setStock] = useState('10');
  const [optionKey, setOptionKey] = useState('Size');
  const [optionValue, setOptionValue] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setSku('');
    setPrice(String(basePrice));
    setStock('10');
    setOptionKey('Size');
    setOptionValue('');
    setIsActive(true);
    setError('');
  };

  const startEdit = (v: AdminVariantRow) => {
    const firstAttr = Object.entries(v.attributes || {})[0];
    setEditingId(v.id);
    setName(v.name);
    setSku(v.sku || '');
    setPrice(v.price !== null ? String(v.price) : String(basePrice));
    setStock(String(v.stock_quantity));
    setOptionKey(firstAttr?.[0] || 'Size');
    setOptionValue(firstAttr?.[1] || '');
    setIsActive(v.is_active);
    setError('');
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const parsedPrice = price.trim() === '' ? null : Number(price);
    const parsedStock = Number(stock);
    const attributes: Record<string, string> = {};
    if (optionKey.trim() && optionValue.trim()) {
      attributes[optionKey.trim()] = optionValue.trim();
    }

    startTransition(async () => {
      const res = await saveProductVariant({
        id: editingId ?? undefined,
        product_id: productId,
        name: name.trim(),
        sku: sku.trim() || null,
        price: parsedPrice,
        stock_quantity: parsedStock,
        attributes,
        is_active: isActive,
      });
      if (!res.ok || !res.variant) {
        setError(res.error || 'Could not save variation.');
        return;
      }

      const saved = res.variant;
      const next = editingId
        ? variants.map((v) => (v.id === saved.id ? saved : v))
        : [...variants, saved];
      setVariants(next);
      onChanged(next);
      resetForm();
    });
  };

  const handleDelete = (variantId: string) => {
    setError('');
    startTransition(async () => {
      const res = await deleteProductVariant(variantId);
      if (!res.ok) {
        setError(res.error || 'Could not delete variation.');
        return;
      }
      const next = variants.filter((v) => v.id !== variantId);
      setVariants(next);
      onChanged(next);
      if (editingId === variantId) resetForm();
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="variants-modal-title"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#e5e5e0] bg-[#faf8f4] p-6 shadow-2xl dark:border-[#2a2f2c] dark:bg-[#181b19]">
        <div className="flex items-start justify-between gap-4 border-b border-[#e5e5e0] pb-4 dark:border-[#2a2f2c]">
          <div>
            <h2
              id="variants-modal-title"
              className="text-lg font-semibold text-[#1c4532] dark:text-[#f1f2ee]"
            >
              Product Variations
            </h2>
            <p className="mt-0.5 text-sm text-[#5c615a] dark:text-[#9aa097]">
              {productName} · Base price ₹{basePrice.toLocaleString('en-IN')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close variations dialog"
            className="cursor-pointer rounded-lg p-1.5 text-[#5c615a] hover:bg-[#e5e5e0]/60"
          >
            ✕
          </button>
        </div>

        {/* Existing Variants List */}
        <div className="mt-4 space-y-2">
          {variants.length === 0 ? (
            <p className="rounded-lg border border-dashed border-[#c7c9c2] bg-white px-4 py-5 text-center text-sm text-[#5c615a]">
              No variations yet. Add sizes, packs, or options below (e.g. 6 Inch, 9 Inch, Pack of 2).
            </p>
          ) : (
            variants.map((v) => (
              <div
                key={v.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e5e5e0] bg-white px-4 py-3 text-sm dark:border-[#2a2f2c] dark:bg-[#111312]"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-[#171916] dark:text-[#f1f2ee]">
                    {v.name}{' '}
                    {!v.is_active && (
                      <span className="ml-1 text-xs font-normal text-[#7c7f77]">(Hidden)</span>
                    )}
                  </p>
                  <p className="font-mono-num mt-0.5 text-xs text-[#5c615a]">
                    ₹{(v.price ?? basePrice).toLocaleString('en-IN')} · Stock: {v.stock_quantity}
                    {v.sku ? ` · SKU: ${v.sku}` : ''}
                    {Object.entries(v.attributes || {})
                      .map(([k, val]) => ` · ${k}: ${val}`)
                      .join('')}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => startEdit(v)}
                    className="cursor-pointer rounded-md border border-[#e5e5e0] px-2.5 py-1 text-xs font-medium text-[#1c4532] hover:bg-[#edf3ef]"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => handleDelete(v.id)}
                    className="cursor-pointer rounded-md border border-[#fecaca] px-2.5 py-1 text-xs font-medium text-[#b91c1c] hover:bg-[#fef2f2]"
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Add / Edit Variant Form */}
        <form onSubmit={handleSave} className="mt-6 rounded-xl border border-[#e5e5e0] bg-white p-4 dark:border-[#2a2f2c] dark:bg-[#111312]">
          <h3 className="mb-3 text-sm font-semibold text-[#1c4532] dark:text-[#f1f2ee]">
            {editingId ? 'Edit variation' : 'Add new variation'}
          </h3>

          {error && (
            <p role="alert" className="mb-3 rounded-lg bg-[#fef2f2] px-3 py-2 text-xs text-[#b91c1c]">
              {error}
            </p>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-medium text-[#464b44]">
              Variation Name *
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. 6 Inch / Pack of 2"
                className="mt-1 min-h-9 w-full rounded-lg border border-[#e5e5e0] px-3 text-sm text-[#171916]"
              />
            </label>
            <label className="text-xs font-medium text-[#464b44]">
              SKU (optional)
              <input
                type="text"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="e.g. RN-PYR-6IN"
                className="mt-1 min-h-9 w-full rounded-lg border border-[#e5e5e0] px-3 font-mono-num text-sm text-[#171916]"
              />
            </label>
            <label className="text-xs font-medium text-[#464b44]">
              Price (₹)
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                className="mt-1 min-h-9 w-full rounded-lg border border-[#e5e5e0] px-3 font-mono-num text-sm text-[#171916]"
              />
            </label>
            <label className="text-xs font-medium text-[#464b44]">
              Stock Quantity
              <input
                type="number"
                step="1"
                min="0"
                required
                value={stock}
                onChange={(e) => setStock(e.target.value)}
                className="mt-1 min-h-9 w-full rounded-lg border border-[#e5e5e0] px-3 font-mono-num text-sm text-[#171916]"
              />
            </label>
            <label className="text-xs font-medium text-[#464b44]">
              Option Label (optional)
              <input
                type="text"
                value={optionKey}
                onChange={(e) => setOptionKey(e.target.value)}
                placeholder="e.g. Size, Color, Pack"
                className="mt-1 min-h-9 w-full rounded-lg border border-[#e5e5e0] px-3 text-sm text-[#171916]"
              />
            </label>
            <label className="text-xs font-medium text-[#464b44]">
              Option Value (optional)
              <input
                type="text"
                value={optionValue}
                onChange={(e) => setOptionValue(e.target.value)}
                placeholder="e.g. Large, Brass, 2 Units"
                className="mt-1 min-h-9 w-full rounded-lg border border-[#e5e5e0] px-3 text-sm text-[#171916]"
              />
            </label>
          </div>

          <label className="mt-3 inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#464b44]">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-4 w-4 accent-[#1c4532]"
            />
            Visible on product page
          </label>

          <div className="mt-4 flex flex-wrap justify-end gap-2">
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="min-h-9 cursor-pointer rounded-lg border border-[#e5e5e0] px-3.5 text-xs font-medium text-[#5c615a]"
              >
                Cancel edit
              </button>
            )}
            <button
              type="submit"
              disabled={pending}
              className="min-h-9 cursor-pointer rounded-lg bg-[#1c4532] px-4 text-xs font-semibold text-white hover:bg-[#153526] disabled:opacity-60"
            >
              {pending ? 'Saving…' : editingId ? 'Save variation' : 'Add variation'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
