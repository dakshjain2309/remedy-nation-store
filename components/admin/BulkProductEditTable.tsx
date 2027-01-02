'use client';

import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  saveProductBatchEdits,
  updateProductInline,
  type AdminProductImageRow,
  type InlineProductUpdateInput,
} from '@/app/admin/products/actions';
import { useErpStore } from '@/lib/store/erp-store';
import type { ErpProductMeta } from '@/lib/erp/types';
import { useMounted } from '@/components/erp/ErpUI';
import ProductVariantsModal, {
  type AdminVariantRow,
} from '@/components/admin/ProductVariantsModal';
import ProductImagesModal from '@/components/admin/ProductImagesModal';
import ProductDescriptionModal from '@/components/admin/ProductDescriptionModal';

export interface AdminProductRow {
  id: string;
  name: string;
  slug: string;
  sku: string | null;
  description?: string | null;
  price: number;
  compare_at_price: number | null;
  stock_quantity: number;
  is_active: boolean;
  is_featured: boolean;
  category_id: string | null;
  hsn_code: string | null;
  gst_rate: number | null;
  variants?: AdminVariantRow[];
  images?: AdminProductImageRow[];
}

export interface AdminCategoryOption {
  id: string;
  name: string;
}

type DraftRow = {
  name: string;
  sku: string;
  price: string;
  compare_at_price: string;
  stock_quantity: string;
  hsn_code: string;
  gst_rate: string;
  category_id: string;
  is_active: boolean;
  is_featured: boolean;
};

const TAX_SLAB_OPTIONS = ['', '0', '3', '5', '12', '18', '28'];

export default function BulkProductEditTable({
  products,
  categories,
}: {
  products: AdminProductRow[];
  categories: AdminCategoryOption[];
}) {
  const router = useRouter();
  const mounted = useMounted();
  const productMeta = useErpStore((s) => s.productMeta);
  const upsertProductMeta = useErpStore((s) => s.upsertProductMeta);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'hidden' | 'low_stock'>('all');
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [editAllMode, setEditAllMode] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, DraftRow>>({});
  const [variantsMap, setVariantsMap] = useState<Record<string, AdminVariantRow[]>>(() =>
    Object.fromEntries(products.map((p) => [p.id, p.variants ?? []]))
  );
  const [imagesMap, setImagesMap] = useState<Record<string, AdminProductImageRow[]>>(() =>
    Object.fromEntries(products.map((p) => [p.id, p.images ?? []]))
  );
  const [descriptionsMap, setDescriptionsMap] = useState<Record<string, string | null>>(() =>
    Object.fromEntries(products.map((p) => [p.id, p.description ?? null]))
  );
  const [activeVariantProduct, setActiveVariantProduct] = useState<AdminProductRow | null>(null);
  const [activeImagesProduct, setActiveImagesProduct] = useState<AdminProductRow | null>(null);
  const [activeDescriptionProduct, setActiveDescriptionProduct] = useState<AdminProductRow | null>(null);

  const [feedback, setFeedback] = useState<{ msg: string; tone: 'success' | 'error' | 'warn' } | null>(null);
  const [pending, startTransition] = useTransition();

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c.name])),
    [categories]
  );

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (statusFilter === 'active' && !p.is_active) return false;
      if (statusFilter === 'hidden' && p.is_active) return false;
      if (statusFilter === 'low_stock' && p.stock_quantity > 5) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q)
      );
    });
  }, [products, search, statusFilter]);

  const makeDraft = (p: AdminProductRow): DraftRow => {
    const localMeta = mounted ? productMeta[p.id] : undefined;
    const hsn = localMeta?.hsn_code || p.hsn_code || '';
    const gst =
      localMeta?.gst_rate !== undefined
        ? String(localMeta.gst_rate)
        : p.gst_rate !== null && p.gst_rate !== undefined
          ? String(p.gst_rate)
          : '';
    return {
      name: p.name,
      sku: p.sku ?? '',
      price: String(p.price ?? 0),
      compare_at_price:
        p.compare_at_price !== null && p.compare_at_price !== undefined
          ? String(p.compare_at_price)
          : '',
      stock_quantity: String(p.stock_quantity ?? 0),
      hsn_code: hsn,
      gst_rate: gst,
      category_id: p.category_id ?? '',
      is_active: p.is_active,
      is_featured: p.is_featured,
    };
  };

  const getDraft = (p: AdminProductRow): DraftRow => drafts[p.id] ?? makeDraft(p);

  const updateDraftField = <K extends keyof DraftRow>(
    p: AdminProductRow,
    key: K,
    value: DraftRow[K]
  ) => {
    setDrafts((prev) => ({
      ...prev,
      [p.id]: {
        ...(prev[p.id] ?? makeDraft(p)),
        [key]: value,
      },
    }));
  };

  const startSingleEdit = (p: AdminProductRow) => {
    setFeedback(null);
    setEditAllMode(false);
    setEditingRowId(p.id);
    setDrafts((prev) => ({ ...prev, [p.id]: prev[p.id] ?? makeDraft(p) }));
  };

  const cancelSingleEdit = (id: string) => {
    setEditingRowId(null);
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const toggleEditAll = () => {
    setFeedback(null);
    if (editAllMode) {
      setEditAllMode(false);
      setDrafts({});
    } else {
      const next: Record<string, DraftRow> = {};
      for (const p of filteredProducts) next[p.id] = makeDraft(p);
      setDrafts(next);
      setEditingRowId(null);
      setEditAllMode(true);
    }
  };

  const draftToPayload = (p: AdminProductRow, d: DraftRow): InlineProductUpdateInput => ({
    id: p.id,
    name: d.name.trim(),
    sku: d.sku.trim() || null,
    price: Number(d.price),
    compare_at_price: d.compare_at_price.trim() === '' ? null : Number(d.compare_at_price),
    stock_quantity: Number(d.stock_quantity),
    category_id: d.category_id || null,
    is_active: d.is_active,
    is_featured: d.is_featured,
    hsn_code: d.hsn_code.trim() || null,
    gst_rate: d.gst_rate.trim() === '' ? null : Number(d.gst_rate),
  });

  const mirrorErpMeta = (rows: InlineProductUpdateInput[]) => {
    const productById = new Map(products.map((p) => [p.id, p]));
    for (const row of rows) {
      const existing = productMeta[row.id];
      const prod = productById.get(row.id);
      if (row.hsn_code || row.gst_rate !== null) {
        const nextMeta: ErpProductMeta = {
          product_id: row.id,
          barcode: existing?.barcode ?? '',
          hsn_code: row.hsn_code ?? existing?.hsn_code ?? '',
          purchase_price: existing?.purchase_price ?? 0,
          mrp: row.compare_at_price ?? existing?.mrp ?? row.price,
          gst_rate: row.gst_rate ?? existing?.gst_rate ?? 0,
          tax_supply_type: existing?.tax_supply_type ?? 'taxable',
          unit: existing?.unit ?? 'PCS',
          opening_stock: existing?.opening_stock ?? Number(prod?.stock_quantity ?? 0),
          min_stock: existing?.min_stock ?? 5,
          max_stock: existing?.max_stock ?? 100,
          default_supplier_id: existing?.default_supplier_id ?? '',
          location: existing?.location ?? '',
          ...(existing?.stock_override !== undefined
            ? { stock_override: existing.stock_override }
            : {}),
        };
        upsertProductMeta(nextMeta);
      }
    }
  };

  const handleSaveSingle = (p: AdminProductRow) => {
    setFeedback(null);
    const payload = draftToPayload(p, getDraft(p));
    startTransition(async () => {
      const res = await updateProductInline(payload);
      if (!res.ok) {
        setFeedback({ msg: res.error || 'Could not save product.', tone: 'error' });
        return;
      }
      mirrorErpMeta([payload]);
      setEditingRowId(null);
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[p.id];
        return next;
      });
      setFeedback({
        msg: res.warning ? `Saved "${payload.name}". ${res.warning}` : `Saved "${payload.name}".`,
        tone: res.warning ? 'warn' : 'success',
      });
      router.refresh();
    });
  };

  const handleSaveAll = () => {
    setFeedback(null);
    const rows = filteredProducts
      .filter((p) => drafts[p.id])
      .map((p) => draftToPayload(p, drafts[p.id]));

    if (rows.length === 0) {
      setFeedback({ msg: 'No changes to save.', tone: 'warn' });
      return;
    }

    startTransition(async () => {
      const res = await saveProductBatchEdits(rows);
      if (!res.ok) {
        setFeedback({ msg: res.error || 'Could not save edits.', tone: 'error' });
        return;
      }
      mirrorErpMeta(rows);
      setEditAllMode(false);
      setDrafts({});
      setFeedback({
        msg: res.warning
          ? `Saved ${res.updatedCount} product(s). ${res.warning}`
          : `Saved ${res.updatedCount} product(s).`,
        tone: res.warning ? 'warn' : 'success',
      });
      router.refresh();
    });
  };

  const cellInput =
    'min-h-8 w-full rounded-md border border-[#d4cfc2] bg-white px-2 text-[12px] text-[#171916] focus:border-[#1c4532] focus:outline-none dark:border-[#3c433e] dark:bg-[#111312] dark:text-[#f1f2ee]';

  return (
    <div className="mt-6 space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e5e5e0] bg-white p-3.5 dark:border-[#2a2f2c] dark:bg-[#181b19]">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, SKU, or slug…"
            className="min-h-9 w-full max-w-xs rounded-lg border border-[#e5e5e0] bg-white px-3 text-[13px] text-[#171916] dark:border-[#2a2f2c] dark:bg-[#111312] dark:text-[#f1f2ee]"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="min-h-9 rounded-lg border border-[#e5e5e0] bg-white px-3 text-[13px] text-[#171916] dark:border-[#2a2f2c] dark:bg-[#111312] dark:text-[#f1f2ee]"
          >
            <option value="all">All products</option>
            <option value="active">Active only</option>
            <option value="hidden">Hidden only</option>
            <option value="low_stock">Low stock (≤5)</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {editAllMode ? (
            <>
              <button
                type="button"
                disabled={pending}
                onClick={toggleEditAll}
                className="min-h-9 cursor-pointer rounded-lg border border-[#e5e5e0] bg-white px-3.5 py-1.5 text-[13px] font-medium text-[#5c615a] hover:bg-[#f6f6f4]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={handleSaveAll}
                className="min-h-9 cursor-pointer rounded-lg bg-[#1c4532] px-4 py-1.5 text-[13px] font-semibold text-white hover:bg-[#153526] disabled:opacity-60"
              >
                {pending ? 'Saving…' : 'Save all changes'}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={toggleEditAll}
              className="min-h-9 cursor-pointer rounded-lg border border-[#1c4532] bg-white px-3.5 py-1.5 text-[13px] font-semibold text-[#1c4532] hover:bg-[#edf3ef]"
            >
              Edit all inline
            </button>
          )}
        </div>
      </div>

      {editAllMode && (
        <p className="rounded-xl border border-[#1c4532]/20 bg-[#faf8f4] px-4 py-2.5 text-[12px] text-[#464b44]">
          Spreadsheet edit mode active — customize each product&apos;s own Price, MRP, HSN Code, GST Tax Rate (%), SKU, and Stock right inside the table, then click <strong>Save all changes</strong>.
        </p>
      )}

      {feedback && (
        <p
          role={feedback.tone === 'error' ? 'alert' : 'status'}
          className={`rounded-xl border px-4 py-3 text-[13px] font-medium ${
            feedback.tone === 'error'
              ? 'border-[#b91c1c]/25 bg-[#fef2f2] text-[#b91c1c]'
              : feedback.tone === 'warn'
                ? 'border-[#b45309]/25 bg-[#fffbeb] text-[#92400e]'
                : 'border-[#15803d]/25 bg-[#edf3ef] text-[#1c4532]'
          }`}
        >
          {feedback.msg}
        </p>
      )}

      {/* Inline Editable Products Table */}
      <div className="overflow-hidden rounded-xl border border-[#e5e5e0] bg-white dark:border-[#2a2f2c] dark:bg-[#181b19]">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1120px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[#e5e5e0] text-[12px] font-medium text-[#5c615a] dark:border-[#2a2f2c] dark:text-[#9aa097]">
                <th className="px-4 py-3">Product</th>
                <th className="px-3 py-3 w-28">SKU</th>
                <th className="px-3 py-3 w-24">HSN</th>
                <th className="px-3 py-3 w-20 text-right">GST %</th>
                <th className="px-3 py-3 w-24 text-right">Price (₹)</th>
                <th className="px-3 py-3 w-24 text-right">MRP (₹)</th>
                <th className="px-3 py-3 w-20 text-right">Stock</th>
                <th className="px-3 py-3 w-28">Status</th>
                <th className="px-4 py-3 text-right w-80">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e5e5e0] text-[13px] dark:divide-[#2a2f2c]">
              {filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-6 py-10 text-center text-[13px] text-[#5c615a]">
                    No products match your filter.
                  </td>
                </tr>
              ) : (
                filteredProducts.map((product) => {
                  const isEditing = editAllMode || editingRowId === product.id;
                  const draft = getDraft(product);
                  const localMeta = mounted ? productMeta[product.id] : undefined;
                  const displayHsn = localMeta?.hsn_code || product.hsn_code || '—';
                  const displayGst =
                    localMeta?.gst_rate !== undefined
                      ? localMeta.gst_rate
                      : product.gst_rate;
                  const variantCount = (variantsMap[product.id] ?? []).length;
                  const productImages = imagesMap[product.id] ?? [];
                  const mainImage = productImages[0]?.url || null;
                  const hasDescription = Boolean((descriptionsMap[product.id] ?? '').trim());

                  return (
                    <tr
                      key={product.id}
                      className={`transition-colors ${
                        isEditing
                          ? 'bg-[#faf8f4] dark:bg-[#1a221e]'
                          : 'hover:bg-[#f6f6f4] dark:hover:bg-[#212522]'
                      }`}
                    >
                      {/* Product name + category */}
                      <td className="px-4 py-2.5">
                        {isEditing ? (
                          <div className="space-y-1.5">
                            <input
                              type="text"
                              value={draft.name}
                              onChange={(e) => updateDraftField(product, 'name', e.target.value)}
                              className={cellInput}
                            />
                            <select
                              value={draft.category_id}
                              onChange={(e) => updateDraftField(product, 'category_id', e.target.value)}
                              className={cellInput}
                            >
                              <option value="">Uncategorized</option>
                              {categories.map((cat) => (
                                <option key={cat.id} value={cat.id}>
                                  {cat.name}
                                </option>
                              ))}
                            </select>
                          </div>
                        ) : (
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => setActiveImagesProduct(product)}
                              aria-label={`Manage images for ${product.name}`}
                              title="Manage product images"
                              className="relative h-10 w-10 shrink-0 cursor-pointer overflow-hidden rounded-lg border border-[#e5e5e0] bg-[#f2ede3] transition-opacity hover:opacity-85 dark:border-[#2a2f2c]"
                            >
                              {mainImage ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={mainImage}
                                  alt={product.name}
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <span className="flex h-full w-full items-center justify-center text-[#8c9189]">
                                  <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.6} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12z" />
                                  </svg>
                                </span>
                              )}
                            </button>
                            <div className="min-w-0">
                              <Link
                                href={`/product/${product.slug}`}
                                className="font-medium text-[#171916] hover:text-[#1c4532] hover:underline dark:text-[#f1f2ee]"
                              >
                                {product.name}
                              </Link>
                              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[#5c615a]">
                                {product.category_id && categoryMap.get(product.category_id) && (
                                  <span>{categoryMap.get(product.category_id)}</span>
                                )}
                                <span className="font-mono-num text-[#5c615a]">
                                  {productImages.length} {productImages.length === 1 ? 'photo' : 'photos'}
                                </span>
                                {variantCount > 0 && (
                                  <span className="font-mono-num text-[#1c4532]">
                                    {variantCount} {variantCount === 1 ? 'variant' : 'variants'}
                                  </span>
                                )}
                                {!hasDescription && (
                                  <span className="text-[#b45309]">No description</span>
                                )}
                              </div>
                            </div>
                          </div>
                        )}
                      </td>

                      {/* SKU */}
                      <td className="px-3 py-2.5">
                        {isEditing ? (
                          <input
                            type="text"
                            value={draft.sku}
                            onChange={(e) => updateDraftField(product, 'sku', e.target.value)}
                            placeholder="SKU"
                            className={`${cellInput} font-mono-num`}
                          />
                        ) : (
                          <span className="font-mono-num text-[#5c615a]">{product.sku || '—'}</span>
                        )}
                      </td>

                      {/* HSN */}
                      <td className="px-3 py-2.5">
                        {isEditing ? (
                          <input
                            type="text"
                            maxLength={10}
                            value={draft.hsn_code}
                            onChange={(e) =>
                              updateDraftField(product, 'hsn_code', e.target.value.replace(/\D/g, ''))
                            }
                            placeholder="e.g. 8306"
                            className={`${cellInput} font-mono-num`}
                          />
                        ) : (
                          <span className="font-mono-num text-[#5c615a]">{displayHsn}</span>
                        )}
                      </td>

                      {/* GST % */}
                      <td className="px-3 py-2.5 text-right">
                        {isEditing ? (
                          <select
                            value={draft.gst_rate}
                            onChange={(e) => updateDraftField(product, 'gst_rate', e.target.value)}
                            className={`${cellInput} font-mono-num`}
                          >
                            {TAX_SLAB_OPTIONS.map((slab) => (
                              <option key={slab || 'none'} value={slab}>
                                {slab ? `${slab}%` : '—'}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="font-mono-num text-[#5c615a]">
                            {displayGst !== null && displayGst !== undefined ? `${displayGst}%` : '—'}
                          </span>
                        )}
                      </td>

                      {/* Price */}
                      <td className="px-3 py-2.5 text-right">
                        {isEditing ? (
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={draft.price}
                            onChange={(e) => updateDraftField(product, 'price', e.target.value)}
                            className={`${cellInput} text-right font-mono-num`}
                          />
                        ) : (
                          <span className="font-mono-num font-semibold text-[#171916] dark:text-[#f1f2ee]">
                            ₹{Number(product.price).toLocaleString('en-IN')}
                          </span>
                        )}
                      </td>

                      {/* MRP / Compare-at price */}
                      <td className="px-3 py-2.5 text-right">
                        {isEditing ? (
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={draft.compare_at_price}
                            onChange={(e) =>
                              updateDraftField(product, 'compare_at_price', e.target.value)
                            }
                            placeholder="MRP"
                            className={`${cellInput} text-right font-mono-num`}
                          />
                        ) : (
                          <span className="font-mono-num text-[#5c615a]">
                            {product.compare_at_price
                              ? `₹${Number(product.compare_at_price).toLocaleString('en-IN')}`
                              : '—'}
                          </span>
                        )}
                      </td>

                      {/* Stock */}
                      <td className="px-3 py-2.5 text-right">
                        {isEditing ? (
                          <input
                            type="number"
                            step="1"
                            min="0"
                            value={draft.stock_quantity}
                            onChange={(e) =>
                              updateDraftField(product, 'stock_quantity', e.target.value)
                            }
                            className={`${cellInput} text-right font-mono-num`}
                          />
                        ) : (
                          <span
                            className={`font-mono-num font-medium ${
                              product.stock_quantity === 0
                                ? 'text-[#b91c1c]'
                                : product.stock_quantity <= 5
                                  ? 'text-[#b45309]'
                                  : 'text-[#171916] dark:text-[#f1f2ee]'
                            }`}
                          >
                            {product.stock_quantity}
                          </span>
                        )}
                      </td>

                      {/* Status */}
                      <td className="px-3 py-2.5">
                        {isEditing ? (
                          <div className="space-y-1">
                            <select
                              value={draft.is_active ? 'active' : 'hidden'}
                              onChange={(e) =>
                                updateDraftField(product, 'is_active', e.target.value === 'active')
                              }
                              className={cellInput}
                            >
                              <option value="active">Active</option>
                              <option value="hidden">Hidden</option>
                            </select>
                            <label className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-[#5c615a]">
                              <input
                                type="checkbox"
                                checked={draft.is_featured}
                                onChange={(e) =>
                                  updateDraftField(product, 'is_featured', e.target.checked)
                                }
                                className="h-3.5 w-3.5 accent-[#1c4532]"
                              />
                              Featured
                            </label>
                          </div>
                        ) : (
                          <span
                            className={`text-[12px] font-medium ${
                              product.is_active ? 'text-[#15803d]' : 'text-[#5c615a]'
                            }`}
                          >
                            {product.is_active ? 'Active' : 'Hidden'}
                            {product.is_featured ? ' · ★' : ''}
                          </span>
                        )}
                      </td>

                      {/* Row Actions */}
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {editingRowId === product.id && !editAllMode ? (
                            <>
                              <button
                                type="button"
                                disabled={pending}
                                onClick={() => handleSaveSingle(product)}
                                className="cursor-pointer rounded-md bg-[#1c4532] px-2.5 py-1 text-[12px] font-semibold text-white hover:bg-[#153526] disabled:opacity-60"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                disabled={pending}
                                onClick={() => cancelSingleEdit(product.id)}
                                className="cursor-pointer rounded-md border border-[#e5e5e0] bg-white px-2.5 py-1 text-[12px] font-medium text-[#5c615a]"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <>
                              {!editAllMode && (
                                <button
                                  type="button"
                                  onClick={() => startSingleEdit(product)}
                                  className="cursor-pointer rounded-md border border-[#e5e5e0] bg-white px-2.5 py-1 text-[12px] font-medium text-[#1c4532] hover:bg-[#edf3ef]"
                                >
                                  Edit
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setActiveDescriptionProduct(product)}
                                className={`cursor-pointer whitespace-nowrap rounded-md border px-2.5 py-1 text-[12px] font-medium ${
                                  hasDescription
                                    ? 'border-[#e5e5e0] bg-white text-[#464b44] hover:bg-[#f2ede3]'
                                    : 'border-[#b45309]/40 bg-[#fffbeb] text-[#92400e] hover:bg-[#fef3c7]'
                                }`}
                              >
                                {hasDescription ? 'Description' : 'Add desc'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setActiveImagesProduct(product)}
                                className="cursor-pointer whitespace-nowrap rounded-md border border-[#e5e5e0] bg-white px-2.5 py-1 text-[12px] font-medium text-[#464b44] hover:bg-[#f2ede3]"
                              >
                                Images{productImages.length > 0 ? ` (${productImages.length})` : ''}
                              </button>
                              <button
                                type="button"
                                onClick={() => setActiveVariantProduct(product)}
                                className="cursor-pointer whitespace-nowrap rounded-md border border-[#e5e5e0] bg-white px-2.5 py-1 text-[12px] font-medium text-[#464b44] hover:bg-[#f2ede3]"
                              >
                                Variants{variantCount > 0 ? ` (${variantCount})` : ''}
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Product Variants Manager Modal */}
      {activeVariantProduct && (
        <ProductVariantsModal
          productId={activeVariantProduct.id}
          productName={activeVariantProduct.name}
          basePrice={Number(activeVariantProduct.price)}
          initialVariants={variantsMap[activeVariantProduct.id] ?? []}
          onClose={() => setActiveVariantProduct(null)}
          onChanged={(nextVariants) => {
            setVariantsMap((prev) => ({
              ...prev,
              [activeVariantProduct.id]: nextVariants,
            }));
          }}
        />
      )}

      {/* Product Images Manager Modal */}
      {activeImagesProduct && (
        <ProductImagesModal
          productId={activeImagesProduct.id}
          productName={activeImagesProduct.name}
          initialImages={imagesMap[activeImagesProduct.id] ?? []}
          onClose={() => setActiveImagesProduct(null)}
          onChanged={(nextImages) => {
            setImagesMap((prev) => ({
              ...prev,
              [activeImagesProduct.id]: nextImages,
            }));
          }}
        />
      )}

      {/* Product Description Editor Modal */}
      {activeDescriptionProduct && (
        <ProductDescriptionModal
          productId={activeDescriptionProduct.id}
          productName={activeDescriptionProduct.name}
          initialDescription={descriptionsMap[activeDescriptionProduct.id] ?? null}
          onClose={() => setActiveDescriptionProduct(null)}
          onSaved={(nextDescription) => {
            setDescriptionsMap((prev) => ({
              ...prev,
              [activeDescriptionProduct.id]: nextDescription,
            }));
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
