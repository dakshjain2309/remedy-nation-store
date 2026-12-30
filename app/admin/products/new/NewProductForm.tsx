'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import ProductImageUpload from './ProductImageUpload';

type Props = {
  createProduct: (formData: FormData) => Promise<{ productId: string }>;
};

const fieldClass =
  'mt-1.5 block w-full rounded-lg border border-[#e5e5e0] bg-white px-3.5 py-2.5 text-[14px] text-[#171916] placeholder:text-[#8c9189] focus:border-[#1c4532] focus:outline-none focus:ring-2 focus:ring-[#1c4532]/20 dark:border-[#2a2f2c] dark:bg-[#111312] dark:text-[#f1f2ee] dark:focus:border-[#3d7a5c]';

const labelClass = 'block text-[13px] font-medium text-[#171916] dark:text-[#f1f2ee]';

export default function NewProductForm({ createProduct }: Props) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    setSaving(true);
    setError('');
    setStatus('Creating product...');

    const form = event.currentTarget;
    const formData = new FormData(form);

    try {
      const files = formData
        .getAll('product_images')
        .filter((item): item is File => item instanceof File && item.size > 0);

      if (files.length > 10) {
        throw new Error('Maximum 10 images are allowed.');
      }

      for (const file of files) {
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
          throw new Error('Only JPG, PNG and WebP images are allowed.');
        }
        if (file.size > 5 * 1024 * 1024) {
          throw new Error('Each image must be 5 MB or smaller.');
        }
      }

      formData.delete('product_images');

      const { productId } = await createProduct(formData);
      const supabase = createClient();

      for (let index = 0; index < files.length; index++) {
        setStatus(`Uploading image ${index + 1} of ${files.length}...`);

        const file = files[index];
        const extension =
          file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';

        const path = `${productId}/${crypto.randomUUID()}.${extension}`;

        const { error: uploadError } = await supabase.storage
          .from('product-images')
          .upload(path, file, {
            contentType: file.type,
            upsert: false,
          });

        if (uploadError) {
          throw new Error(`Image ${index + 1}: ${uploadError.message}`);
        }

        const { data: publicUrl } = supabase.storage.from('product-images').getPublicUrl(path);

        const { error: imageError } = await supabase.from('product_images').insert({
          product_id: productId,
          url: publicUrl.publicUrl,
          alt_text: String(formData.get('name') || ''),
          position: index,
        });

        if (imageError) {
          await supabase.storage.from('product-images').remove([path]);
          throw new Error(`Image ${index + 1}: ${imageError.message}`);
        }
      }

      setStatus('Product saved successfully.');
      router.push('/admin/products');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save product.');
      setStatus('');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(260px,1fr)]">
        {/* Core details */}
        <section className="space-y-5 rounded-xl border border-[#e5e5e0] bg-white p-6 dark:border-[#2a2f2c] dark:bg-[#181b19]">
          <h2 className="text-[16px] font-semibold text-[#171916] dark:text-[#f1f2ee]">
            Product details
          </h2>

          <div>
            <label htmlFor="name" className={labelClass}>
              Product name *
            </label>
            <input
              id="name"
              name="name"
              required
              maxLength={200}
              placeholder="Brass Vastu Deer Pair"
              className={fieldClass}
            />
          </div>

          <div>
            <label htmlFor="slug" className={labelClass}>
              URL slug *
            </label>
            <input
              id="slug"
              name="slug"
              required
              pattern="[a-z0-9]+(-[a-z0-9]+)*"
              placeholder="brass-vastu-deer"
              className={`${fieldClass} font-mono-num`}
            />
            <p className="mt-1.5 text-[12px] text-[#5c615a] dark:text-[#9aa097]">
              Lowercase letters, numbers, and hyphens only.
            </p>
          </div>

          <div>
            <label htmlFor="description" className={labelClass}>
              Description
            </label>
            <textarea
              id="description"
              name="description"
              rows={5}
              placeholder="Describe dimensions, placement guidance, and materials..."
              className={`${fieldClass} resize-y`}
            />
          </div>
        </section>

        {/* Pricing, inventory & visibility */}
        <div className="space-y-6">
          <section className="space-y-4 rounded-xl border border-[#e5e5e0] bg-white p-6 dark:border-[#2a2f2c] dark:bg-[#181b19]">
            <h2 className="text-[16px] font-semibold text-[#171916] dark:text-[#f1f2ee]">
              Pricing & stock
            </h2>

            <div>
              <label htmlFor="price" className={labelClass}>
                Selling price (₹) *
              </label>
              <input
                id="price"
                name="price"
                type="number"
                min="0"
                step="0.01"
                required
                className={`${fieldClass} font-mono-num`}
              />
            </div>

            <div>
              <label htmlFor="stock_quantity" className={labelClass}>
                Stock quantity *
              </label>
              <input
                id="stock_quantity"
                name="stock_quantity"
                type="number"
                min="0"
                step="1"
                required
                className={`${fieldClass} font-mono-num`}
              />
            </div>

            <div>
              <label htmlFor="sku" className={labelClass}>
                SKU / Product code
              </label>
              <input id="sku" name="sku" className={`${fieldClass} font-mono-num`} />
            </div>
          </section>

          <section className="space-y-3 rounded-xl border border-[#e5e5e0] bg-white p-6 dark:border-[#2a2f2c] dark:bg-[#181b19]">
            <h2 className="text-[16px] font-semibold text-[#171916] dark:text-[#f1f2ee]">
              Visibility
            </h2>

            <label className="flex cursor-pointer items-start gap-3 text-[14px] text-[#171916] dark:text-[#f1f2ee]">
              <input
                type="checkbox"
                name="is_active"
                defaultChecked
                className="mt-1 h-4 w-4 rounded border-[#c7c9c2] accent-[#1c4532]"
              />
              <span>
                <span className="font-medium">Active</span>
                <span className="block text-[12px] text-[#5c615a] dark:text-[#9aa097]">
                  Show this product on the storefront
                </span>
              </span>
            </label>

            <label className="flex cursor-pointer items-start gap-3 text-[14px] text-[#171916] dark:text-[#f1f2ee]">
              <input
                type="checkbox"
                name="is_featured"
                className="mt-1 h-4 w-4 rounded border-[#c7c9c2] accent-[#1c4532]"
              />
              <span>
                <span className="font-medium">Featured</span>
                <span className="block text-[12px] text-[#5c615a] dark:text-[#9aa097]">
                  Highlight in featured collections
                </span>
              </span>
            </label>
          </section>
        </div>
      </div>

      {/* Product images */}
      <section className="rounded-xl border border-[#e5e5e0] bg-white p-6 dark:border-[#2a2f2c] dark:bg-[#181b19]">
        <ProductImageUpload />
      </section>

      {status && (
        <p role="status" className="text-[14px] font-medium text-[#1c4532] dark:text-[#7bc49f]">
          {status}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-[#fecaca] bg-[#fef2f2] px-4 py-3 text-[14px] text-[#991b1b] dark:border-[#7f1d1d] dark:bg-[#2b1414] dark:text-[#fca5a5]"
        >
          {error}
        </p>
      )}

      <div className="flex items-center justify-end gap-3">
        <button
          type="button"
          onClick={() => router.push('/admin/products')}
          className="min-h-10 rounded-lg border border-[#e5e5e0] bg-white px-5 py-2 text-[14px] font-medium text-[#171916] hover:bg-[#efefeb] dark:border-[#2a2f2c] dark:bg-[#181b19] dark:text-[#f1f2ee] dark:hover:bg-[#212522]"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={saving}
          className="min-h-10 rounded-lg bg-[#1c4532] px-6 py-2 text-[14px] font-semibold text-white transition-colors hover:bg-[#153526] disabled:cursor-wait disabled:opacity-60 dark:bg-[#3d7a5c] dark:hover:bg-[#4a8d6c]"
        >
          {saving ? 'Saving...' : 'Save product'}
        </button>
      </div>
    </form>
  );
}
