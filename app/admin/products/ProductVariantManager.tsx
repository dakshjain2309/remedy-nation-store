'use client';

import { useState, type FormEvent } from 'react';
import type { ProductVariant } from '@/types';
import { saveProductVariant } from './actions';

export default function ProductVariantManager({
  productId,
  initialVariants,
}: {
  productId: string;
  initialVariants: ProductVariant[];
}) {
  const [variants, setVariants] = useState(initialVariants);

  function updateVariant(variant: ProductVariant) {
    setVariants((current) => {
      const exists = current.some((item) => item.id === variant.id);
      return exists
        ? current.map((item) => item.id === variant.id ? variant : item)
        : [...current, variant].sort((a, b) => a.created_at.localeCompare(b.created_at));
    });
  }

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-5 sm:p-6">
      <div>
        <h2 className="text-lg font-semibold text-gray-900">Product variants</h2>
        <p className="mt-1 text-sm text-gray-600">
          Set options such as size and colour in the attributes JSON. Deactivate variants to stop selling them.
        </p>
      </div>

      <div className="mt-5 space-y-4">
        {variants.map((variant) => (
          <VariantForm
            key={variant.id}
            productId={productId}
            variant={variant}
            onSaved={updateVariant}
          />
        ))}
        {variants.length === 0 && (
          <p className="text-sm text-gray-500">No variants have been added to this product.</p>
        )}
      </div>

      <div className="mt-6 border-t border-gray-200 pt-5">
        <h3 className="font-medium text-gray-900">Add variant</h3>
        <VariantForm productId={productId} onSaved={updateVariant} />
      </div>
    </section>
  );
}

function VariantForm({
  productId,
  variant,
  onSaved,
}: {
  productId: string;
  variant?: ProductVariant;
  onSaved: (variant: ProductVariant) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    const form = event.currentTarget;
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const savedVariant = await saveProductVariant(new FormData(form));
      onSaved(savedVariant);
      setSuccess(variant ? 'Variant saved.' : 'Variant added.');
      if (!variant) form.reset();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save variant.');
    } finally {
      setSaving(false);
    }
  }

  const inputClass =
    'mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-gray-700 focus:ring-1 focus:ring-gray-700';
  const labelClass = 'block text-sm font-medium text-gray-700';

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-lg border border-gray-200 p-4"
    >
      <input type="hidden" name="product_id" value={productId} />
      <input type="hidden" name="variant_id" value={variant?.id ?? ''} />
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={labelClass}>
          Variant name
          <input
            name="name"
            required
            maxLength={200}
            defaultValue={variant?.name ?? ''}
            placeholder="Black — Medium"
            className={inputClass}
          />
        </label>
        <label className={labelClass}>
          SKU
          <input
            name="sku"
            maxLength={200}
            defaultValue={variant?.sku ?? ''}
            className={inputClass}
          />
        </label>
        <label className={labelClass}>
          Variant price (₹; blank uses product price)
          <input
            name="price"
            type="number"
            min="0"
            max="99999999.99"
            step="0.01"
            defaultValue={variant?.price ?? ''}
            className={inputClass}
          />
        </label>
        <label className={labelClass}>
          Stock quantity
          <input
            name="stock_quantity"
            type="number"
            min="0"
            max="2147483647"
            step="1"
            required
            defaultValue={variant?.stock_quantity ?? 0}
            className={inputClass}
          />
        </label>
        <label className={`${labelClass} sm:col-span-2`}>
          Attributes (JSON; use string values such as {"{\"size\":\"M\",\"color\":\"Black\"}"})
          <textarea
            name="attributes"
            rows={3}
            defaultValue={JSON.stringify(variant?.attributes ?? {}, null, 2)}
            className={inputClass}
          />
        </label>
      </div>
      <label className="mt-4 flex items-center gap-2 text-sm text-gray-700">
        <input
          type="checkbox"
          name="is_active"
          defaultChecked={variant?.is_active ?? true}
          className="h-4 w-4 accent-gray-900"
        />
        Active — available for purchase
      </label>
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
      {success && <p role="status" className="mt-3 text-sm text-green-700">{success}</p>}
      <button
        type="submit"
        disabled={saving}
        className="mt-4 min-h-10 rounded-lg bg-gray-900 px-4 py-2 text-sm font-semibold text-white hover:bg-gray-700 disabled:cursor-wait disabled:opacity-60"
      >
        {saving ? 'Saving…' : variant ? 'Save variant' : 'Add variant'}
      </button>
    </form>
  );
}
