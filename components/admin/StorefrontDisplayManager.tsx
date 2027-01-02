'use client';

import { useMemo, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { formatPrice } from '@/lib/utils';
import {
  getDiscountPercent,
  type OfferDisplayMode,
  type StorefrontDisplayConfig,
} from '@/lib/storefront-display';
import {
  saveCategoryDisplay,
  saveFeaturedProducts,
  saveOfferSettings,
} from '@/app/admin/display/actions';

export type DisplayAdminProduct = {
  id: string;
  name: string;
  slug: string;
  sku: string | null;
  price: number;
  compare_at_price: number | null;
  stock_quantity: number;
  is_active: boolean;
  is_featured: boolean;
  category_name: string | null;
  image_url: string | null;
};

export type DisplayAdminCategory = {
  id: string;
  name: string;
  slug: string;
  image_url: string | null;
  product_count: number;
};

interface StorefrontDisplayManagerProps {
  products: DisplayAdminProduct[];
  categories: DisplayAdminCategory[];
  initialDisplay: StorefrontDisplayConfig;
  settingsError?: string | null;
}

type TabKey = 'featured' | 'offers' | 'categories';

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

function moveItem<T>(list: T[], index: number, delta: number): T[] {
  const target = index + delta;
  if (target < 0 || target >= list.length) return list;
  const copy = [...list];
  const [moved] = copy.splice(index, 1);
  copy.splice(target, 0, moved);
  return copy;
}

function moveToTop<T>(list: T[], index: number): T[] {
  if (index <= 0 || index >= list.length) return list;
  const copy = [...list];
  const [moved] = copy.splice(index, 1);
  copy.unshift(moved);
  return copy;
}

export default function StorefrontDisplayManager({
  products,
  categories,
  initialDisplay,
  settingsError = null,
}: StorefrontDisplayManagerProps) {
  const router = useRouter();
  const noticeRef = useRef<HTMLDivElement>(null);
  const [activeTab, setActiveTab] = useState<TabKey>('featured');
  const [isPending, startTransition] = useTransition();
  const [notice, setNotice] = useState<{
    kind: 'success' | 'warning' | 'error';
    text: string;
  } | null>(
    settingsError
      ? {
          kind: 'error',
          text: `Could not read saved display settings: ${settingsError}`,
        }
      : null
  );

  // Featured state
  const [featuredIds, setFeaturedIds] = useState<string[]>(() => {
    if (initialDisplay.featured_configured) {
      return initialDisplay.featured_product_ids.filter((id) =>
        products.some((p) => p.id === id)
      );
    }
    return products.filter((p) => p.is_featured && p.is_active).map((p) => p.id);
  });
  const [savedFeaturedIds, setSavedFeaturedIds] = useState<string[]>(() =>
    initialDisplay.featured_configured
      ? initialDisplay.featured_product_ids.filter((id) =>
          products.some((p) => p.id === id)
        )
      : []
  );
  const [featuredConfigured, setFeaturedConfigured] = useState<boolean>(
    initialDisplay.featured_configured
  );
  const [featuredSearch, setFeaturedSearch] = useState('');

  // Offers state
  const [offerMode, setOfferMode] = useState<OfferDisplayMode>(initialDisplay.offer_mode);
  const [offerIds, setOfferIds] = useState<string[]>(() => {
    if (initialDisplay.offer_product_ids.length > 0) {
      return initialDisplay.offer_product_ids.filter((id) =>
        products.some((p) => p.id === id)
      );
    }
    return products
      .filter((p) => p.is_active && getDiscountPercent(p.price, p.compare_at_price) > 0)
      .map((p) => p.id);
  });
  const [offerSearch, setOfferSearch] = useState('');
  const [compareAtDrafts, setCompareAtDrafts] = useState<Record<string, string>>(() => {
    const drafts: Record<string, string> = {};
    for (const p of products) {
      drafts[p.id] = p.compare_at_price !== null ? String(p.compare_at_price) : '';
    }
    return drafts;
  });

  // Categories state
  const [categoryList, setCategoryList] = useState<DisplayAdminCategory[]>(categories);
  const [uploadingCatId, setUploadingCatId] = useState<string | null>(null);

  const productById = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products]
  );

  const featuredProducts = useMemo(
    () =>
      featuredIds
        .map((id) => productById.get(id))
        .filter((p): p is DisplayAdminProduct => Boolean(p)),
    [featuredIds, productById]
  );

  const availableForFeatured = useMemo(() => {
    const selected = new Set(featuredIds);
    const q = featuredSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (!p.is_active || selected.has(p.id)) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        (p.category_name || '').toLowerCase().includes(q)
      );
    });
  }, [products, featuredIds, featuredSearch]);

  const offerProducts = useMemo(
    () =>
      offerIds
        .map((id) => productById.get(id))
        .filter((p): p is DisplayAdminProduct => Boolean(p)),
    [offerIds, productById]
  );

  const availableForOffers = useMemo(() => {
    const selected = new Set(offerIds);
    const q = offerSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (!p.is_active || selected.has(p.id)) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        (p.category_name || '').toLowerCase().includes(q)
      );
    });
  }, [products, offerIds, offerSearch]);

  const activeCatalogCount = useMemo(
    () => products.filter((p) => p.is_active).length,
    [products]
  );

  const isLegacyAllFeatured =
    !featuredConfigured &&
    activeCatalogCount > 12 &&
    featuredIds.length === activeCatalogCount;

  const hasUnsavedFeaturedChanges =
    !featuredConfigured ||
    featuredIds.length !== savedFeaturedIds.length ||
    featuredIds.some((id, index) => id !== savedFeaturedIds[index]);

  const showNotice = (next: { kind: 'success' | 'warning' | 'error'; text: string }) => {
    setNotice(next);
    requestAnimationFrame(() => {
      noticeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  };

  const handleSaveFeatured = () => {
    setNotice(null);
    startTransition(async () => {
      const result = await saveFeaturedProducts(featuredIds);
      if (result.ok) {
        if (!result.warning && result.display) {
          setSavedFeaturedIds(result.display.featured_product_ids);
          setFeaturedConfigured(result.display.featured_configured);
        }
        showNotice({
          kind: result.warning ? 'warning' : 'success',
          text: result.warning
            ? `${result.message || 'Featured products saved.'} ${result.warning}`
            : result.message || 'Featured products saved.',
        });
        router.refresh();
      } else {
        showNotice({
          kind: 'error',
          text: result.error || 'Could not save featured products.',
        });
      }
    });
  };

  const handleSaveOffers = () => {
    setNotice(null);
    const compareAtUpdates: Array<{ id: string; compare_at_price: number | null }> = [];
    for (const p of products) {
      const raw = (compareAtDrafts[p.id] ?? '').trim();
      const parsed = raw === '' ? null : Number(raw);
      if (raw !== '' && (!Number.isFinite(parsed) || parsed! < 0)) {
        setNotice({
          kind: 'error',
          text: `Invalid compare-at price for "${p.name}". Enter a valid number or leave blank.`,
        });
        return;
      }
      const prev = p.compare_at_price;
      if (parsed !== prev) {
        compareAtUpdates.push({ id: p.id, compare_at_price: parsed });
      }
    }

    startTransition(async () => {
      const result = await saveOfferSettings({
        offer_mode: offerMode,
        offer_product_ids: offerIds,
        compare_at_updates: compareAtUpdates,
      });
      if (result.ok) {
        setNotice({ kind: 'success', text: result.message || 'Offer settings saved.' });
        router.refresh();
      } else {
        setNotice({ kind: 'error', text: result.error || 'Could not save offer settings.' });
      }
    });
  };

  const handleCategoryUpload = async (category: DisplayAdminCategory, file: File | null) => {
    if (!file) return;
    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      setNotice({ kind: 'error', text: 'Please upload a JPG, PNG, or WebP image.' });
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setNotice({ kind: 'error', text: 'Image must be 5 MB or smaller.' });
      return;
    }
    setNotice(null);
    setUploadingCatId(category.id);
    try {
      const supabase = createClient();
      const ext =
        file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
      const safeSlug = category.slug.replace(/[^a-z0-9-]/gi, '-').toLowerCase() || 'category';
      const path = `categories/${safeSlug}/${crypto.randomUUID()}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from('product-images')
        .upload(path, file, {
          contentType: file.type,
          upsert: false,
        });
      if (uploadError) {
        throw new Error(`Upload failed: ${uploadError.message}`);
      }
      const { data: publicData } = supabase.storage.from('product-images').getPublicUrl(path);
      setCategoryList((prev) =>
        prev.map((c) => (c.id === category.id ? { ...c, image_url: publicData.publicUrl } : c))
      );
      setNotice({
        kind: 'success',
        text: `Image uploaded for "${category.name}". Click "Save Categories" to publish it.`,
      });
    } catch (err) {
      setNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Unable to upload category image.',
      });
    } finally {
      setUploadingCatId(null);
    }
  };

  const handleSaveCategories = () => {
    setNotice(null);
    startTransition(async () => {
      const result = await saveCategoryDisplay({
        category_order_ids: categoryList.map((c) => c.id),
        categories: categoryList.map((c) => ({
          id: c.id,
          slug: c.slug,
          image_url: c.image_url?.trim() || null,
        })),
      });
      if (result.ok) {
        setNotice({ kind: 'success', text: result.message || 'Category settings saved.' });
        router.refresh();
      } else {
        setNotice({ kind: 'error', text: result.error || 'Could not save category settings.' });
      }
    });
  };

  return (
    <div className="mt-6 space-y-6">
      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Storefront display sections"
        className="flex flex-wrap gap-2 border-b border-[#e5e5e0] pb-3 dark:border-[#2a2f2c]"
      >
        {(
          [
            { key: 'featured', label: `Featured Products (${featuredIds.length})` },
            { key: 'offers', label: `Offers (${offerMode === 'curated' ? offerIds.length : 'Auto'})` },
            { key: 'categories', label: `Categories & Order (${categoryList.length})` },
          ] as Array<{ key: TabKey; label: string }>
        ).map((tab) => (
          <button
            key={tab.key}
            role="tab"
            type="button"
            aria-selected={activeTab === tab.key}
            onClick={() => {
              setActiveTab(tab.key);
              setNotice(null);
            }}
            className={`cursor-pointer rounded-lg px-4 py-2 text-[13px] font-medium transition-colors ${
              activeTab === tab.key
                ? 'bg-[#1c4532] text-white dark:bg-[#3d7a5c]'
                : 'border border-[#e5e5e0] bg-white text-[#171916] hover:bg-[#f4f3ef] dark:border-[#2a2f2c] dark:bg-[#181b19] dark:text-[#f1f2ee] dark:hover:bg-[#212522]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Inline Feedback Banner */}
      {notice && (
        <div
          ref={noticeRef}
          role={notice.kind === 'error' ? 'alert' : 'status'}
          className={`rounded-xl border px-4 py-3 text-[13px] font-medium ${
            notice.kind === 'error'
              ? 'border-[#fecaca] bg-[#fef2f2] text-[#991b1b] dark:border-[#7f1d1d] dark:bg-[#2b1414] dark:text-[#fca5a5]'
              : notice.kind === 'warning'
                ? 'border-[#fde68a] bg-[#fffbeb] text-[#92400e] dark:border-[#78350f] dark:bg-[#291d0e] dark:text-[#fcd34d]'
                : 'border-[#bbf7d0] bg-[#f0fdf4] text-[#166534] dark:border-[#14532d] dark:bg-[#0f2618] dark:text-[#86efac]'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* TAB 1: FEATURED PRODUCTS */}
      {activeTab === 'featured' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#e5e5e0] bg-white p-5 dark:border-[#2a2f2c] dark:bg-[#181b19]">
            <div>
              <h2 className="text-[16px] font-semibold text-[#171916] dark:text-[#f1f2ee]">
                Featured Products
              </h2>
              <p className="mt-1 text-[13px] text-[#5c615a] dark:text-[#9aa097]">
                These products appear in the <strong>Featured Products</strong> section on the{' '}
                <Link href="/" className="underline hover:text-[#1c4532]">
                  homepage
                </Link>{' '}
                and on{' '}
                <Link href="/products?featured=true" className="underline hover:text-[#1c4532]">
                  /products?featured=true
                </Link>{' '}
                in this exact sequence.
                {hasUnsavedFeaturedChanges ? (
                  <span className="ml-2 font-semibold text-[#b45309] dark:text-[#fcd34d]">
                    · Unsaved sequence changes
                  </span>
                ) : (
                  <span className="ml-2 font-medium text-[#166534] dark:text-[#86efac]">
                    · Sequence saved
                  </span>
                )}
              </p>
            </div>
            <button
              type="button"
              disabled={isPending}
              onClick={handleSaveFeatured}
              className="inline-flex min-h-10 cursor-pointer items-center rounded-lg bg-[#1c4532] px-5 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#153526] disabled:opacity-60 dark:bg-[#3d7a5c]"
            >
              {isPending ? 'Saving...' : 'Save Featured'}
            </button>
          </div>

          {isLegacyAllFeatured && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#fde68a] bg-[#fffbeb] px-4 py-3 text-[13px] text-[#92400e] dark:border-[#78350f] dark:bg-[#291d0e] dark:text-[#fcd34d]">
              <span>
                All <strong>{activeCatalogCount}</strong> active products are currently marked as featured by default, so the homepage Featured Products section is paused until you pick specific items.
              </span>
              <button
                type="button"
                onClick={() => setFeaturedIds([])}
                className="shrink-0 cursor-pointer rounded-md border border-[#b45309]/40 bg-white px-3 py-1.5 text-[12px] font-semibold text-[#92400e] hover:bg-[#fef3c7] dark:bg-[#1f160b] dark:text-[#fcd34d]"
              >
                Clear all &amp; pick manually
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Selected Featured */}
            <section className="rounded-xl border border-[#e5e5e0] bg-white p-5 dark:border-[#2a2f2c] dark:bg-[#181b19]">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-[14px] font-semibold text-[#171916] dark:text-[#f1f2ee]">
                  Shown as Featured ({featuredProducts.length})
                </h3>
                {featuredIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setFeaturedIds([])}
                    className="cursor-pointer text-[12px] font-medium text-[#b91c1c] hover:underline dark:text-[#f87171]"
                  >
                    Clear all
                  </button>
                )}
              </div>

              {featuredProducts.length === 0 ? (
                <p className="rounded-lg border border-dashed border-[#c7c9c2] px-4 py-8 text-center text-[13px] text-[#5c615a] dark:border-[#3c433e] dark:text-[#9aa097]">
                  No featured products selected. Add products from the right panel, then click <strong>Save Featured</strong>.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {featuredProducts.map((product, index) => (
                    <li
                      key={product.id}
                      className="flex items-center gap-3 rounded-lg border border-[#e5e5e0] bg-[#fafaf8] p-2.5 dark:border-[#2a2f2c] dark:bg-[#121513]"
                    >
                      <span className="font-mono-num w-6 shrink-0 text-center text-[12px] font-semibold text-[#5c615a] dark:text-[#9aa097]">
                        #{index + 1}
                      </span>
                      {product.image_url ? (
                        <img
                          src={product.image_url}
                          alt={product.name}
                          className="h-11 w-11 shrink-0 rounded-md border border-[#e5e5e0] object-cover dark:border-[#2a2f2c]"
                        />
                      ) : (
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-[#e5e5e0] bg-[#f2ede3] text-[11px] font-medium text-[#8c6c2d] dark:border-[#2a2f2c]">
                          N/A
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-medium text-[#171916] dark:text-[#f1f2ee]">
                          {product.name}
                        </p>
                        <p className="text-[12px] text-[#5c615a] dark:text-[#9aa097]">
                          {formatPrice(product.price)}
                          {product.category_name ? ` · ${product.category_name}` : ''}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={() => setFeaturedIds((prev) => moveToTop(prev, index))}
                          title="Move to top"
                          className="cursor-pointer rounded border border-[#e5e5e0] bg-white px-2 py-1 text-[11px] font-medium text-[#171916] hover:bg-[#f0f0ec] disabled:opacity-35 dark:border-[#2a2f2c] dark:bg-[#181b19] dark:text-[#f1f2ee]"
                        >
                          Top
                        </button>
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={() => setFeaturedIds((prev) => moveItem(prev, index, -1))}
                          aria-label={`Move ${product.name} up`}
                          className="cursor-pointer rounded border border-[#e5e5e0] bg-white px-2 py-1 text-[12px] hover:bg-[#f0f0ec] disabled:opacity-35 dark:border-[#2a2f2c] dark:bg-[#181b19] dark:text-[#f1f2ee]"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          disabled={index === featuredProducts.length - 1}
                          onClick={() => setFeaturedIds((prev) => moveItem(prev, index, 1))}
                          aria-label={`Move ${product.name} down`}
                          className="cursor-pointer rounded border border-[#e5e5e0] bg-white px-2 py-1 text-[12px] hover:bg-[#f0f0ec] disabled:opacity-35 dark:border-[#2a2f2c] dark:bg-[#181b19] dark:text-[#f1f2ee]"
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          onClick={() => setFeaturedIds((prev) => prev.filter((id) => id !== product.id))}
                          aria-label={`Remove ${product.name} from featured`}
                          className="cursor-pointer rounded border border-[#fecaca] bg-[#fef2f2] px-2 py-1 text-[11px] font-medium text-[#991b1b] hover:bg-[#fee2e2] dark:border-[#7f1d1d] dark:bg-[#2b1414] dark:text-[#fca5a5]"
                        >
                          Remove
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Available Products Picker */}
            <section className="rounded-xl border border-[#e5e5e0] bg-white p-5 dark:border-[#2a2f2c] dark:bg-[#181b19]">
              <h3 className="mb-3 text-[14px] font-semibold text-[#171916] dark:text-[#f1f2ee]">
                Add Products to Featured
              </h3>
              <input
                type="search"
                value={featuredSearch}
                onChange={(e) => setFeaturedSearch(e.target.value)}
                placeholder="Search by product name, SKU, or category..."
                className="mb-3 w-full rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-[13px] text-[#171916] outline-none focus:border-[#1c4532] dark:border-[#303632] dark:bg-[#121513] dark:text-[#f1f2ee]"
              />
              <ul className="max-h-[480px] space-y-2 overflow-y-auto pr-1">
                {availableForFeatured.map((product) => (
                  <li
                    key={product.id}
                    className="flex items-center gap-3 rounded-lg border border-[#ecece7] p-2.5 dark:border-[#262b28]"
                  >
                    {product.image_url ? (
                      <img
                        src={product.image_url}
                        alt={product.name}
                        className="h-10 w-10 shrink-0 rounded-md object-cover"
                      />
                    ) : (
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[#f2ede3] text-[10px] font-medium text-[#8c6c2d]">
                        N/A
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium text-[#171916] dark:text-[#f1f2ee]">
                        {product.name}
                      </p>
                      <p className="text-[12px] text-[#5c615a] dark:text-[#9aa097]">
                        {formatPrice(product.price)}
                        {product.category_name ? ` · ${product.category_name}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setFeaturedIds((prev) => [...prev, product.id])}
                      className="shrink-0 cursor-pointer rounded-md border border-[#1c4532] px-2.5 py-1 text-[12px] font-medium text-[#1c4532] hover:bg-[#1c4532] hover:text-white dark:border-[#4a8d6c] dark:text-[#86efac]"
                    >
                      + Add
                    </button>
                  </li>
                ))}
                {availableForFeatured.length === 0 && (
                  <li className="py-6 text-center text-[13px] text-[#5c615a] dark:text-[#9aa097]">
                    No matching products available.
                  </li>
                )}
              </ul>
            </section>
          </div>
        </div>
      )}

      {/* TAB 2: OFFERS */}
      {activeTab === 'offers' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#e5e5e0] bg-white p-5 dark:border-[#2a2f2c] dark:bg-[#181b19]">
            <div>
              <h2 className="text-[16px] font-semibold text-[#171916] dark:text-[#f1f2ee]">
                Offers &amp; Special Pricing
              </h2>
              <p className="mt-1 text-[13px] text-[#5c615a] dark:text-[#9aa097]">
                Choose whether to show only your selected offer products on the homepage and{' '}
                <Link href="/products?offers=true" className="underline hover:text-[#1c4532]">
                  /products?offers=true
                </Link>
                , or automatically display every product with a compare-at price.
              </p>
            </div>
            <button
              type="button"
              disabled={isPending}
              onClick={handleSaveOffers}
              className="inline-flex min-h-10 cursor-pointer items-center rounded-lg bg-[#1c4532] px-5 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#153526] disabled:opacity-60 dark:bg-[#3d7a5c]"
            >
              {isPending ? 'Saving...' : 'Save Offers'}
            </button>
          </div>

          <div className="flex flex-wrap gap-4 rounded-xl border border-[#e5e5e0] bg-white p-4 dark:border-[#2a2f2c] dark:bg-[#181b19]">
            <label className="flex cursor-pointer items-center gap-2 text-[13px] font-medium text-[#171916] dark:text-[#f1f2ee]">
              <input
                type="radio"
                name="offer_mode"
                checked={offerMode === 'curated'}
                onChange={() => setOfferMode('curated')}
                className="accent-[#1c4532]"
              />
              Curated: Show only the products I select below (in order)
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-[13px] font-medium text-[#171916] dark:text-[#f1f2ee]">
              <input
                type="radio"
                name="offer_mode"
                checked={offerMode === 'auto'}
                onChange={() => setOfferMode('auto')}
                className="accent-[#1c4532]"
              />
              Automatic: Show all products with MRP / Compare-at price higher than sale price
            </label>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Selected Offers */}
            <section className="rounded-xl border border-[#e5e5e0] bg-white p-5 dark:border-[#2a2f2c] dark:bg-[#181b19]">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-[14px] font-semibold text-[#171916] dark:text-[#f1f2ee]">
                  Selected Offers ({offerProducts.length})
                </h3>
                {offerIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setOfferIds([])}
                    className="cursor-pointer text-[12px] font-medium text-[#b91c1c] hover:underline dark:text-[#f87171]"
                  >
                    Clear all
                  </button>
                )}
              </div>

              {offerProducts.length === 0 ? (
                <p className="rounded-lg border border-dashed border-[#c7c9c2] px-4 py-8 text-center text-[13px] text-[#5c615a] dark:border-[#3c433e] dark:text-[#9aa097]">
                  No offer products selected yet. Add products from the right panel.
                </p>
              ) : (
                <ul className="space-y-3">
                  {offerProducts.map((product, index) => {
                    const draftRaw = (compareAtDrafts[product.id] ?? '').trim();
                    const draftVal = draftRaw === '' ? null : Number(draftRaw);
                    const previewDiscount =
                      draftVal !== null && Number.isFinite(draftVal)
                        ? getDiscountPercent(product.price, draftVal)
                        : 0;

                    return (
                      <li
                        key={product.id}
                        className="rounded-lg border border-[#e5e5e0] bg-[#fafaf8] p-3 dark:border-[#2a2f2c] dark:bg-[#121513]"
                      >
                        <div className="flex items-center gap-3">
                          <span className="font-mono-num w-6 shrink-0 text-center text-[12px] font-semibold text-[#5c615a] dark:text-[#9aa097]">
                            #{index + 1}
                          </span>
                          {product.image_url ? (
                            <img
                              src={product.image_url}
                              alt={product.name}
                              className="h-11 w-11 shrink-0 rounded-md border border-[#e5e5e0] object-cover dark:border-[#2a2f2c]"
                            />
                          ) : (
                            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md border border-[#e5e5e0] bg-[#f2ede3] text-[11px] font-medium text-[#8c6c2d] dark:border-[#2a2f2c]">
                              N/A
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[13px] font-medium text-[#171916] dark:text-[#f1f2ee]">
                              {product.name}
                            </p>
                            <p className="text-[12px] text-[#5c615a] dark:text-[#9aa097]">
                              Sale price: <strong>{formatPrice(product.price)}</strong>
                              {previewDiscount > 0 ? (
                                <span className="ml-2 font-medium text-[#8c6c2d]">
                                  Save {previewDiscount}%
                                </span>
                              ) : null}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              disabled={index === 0}
                              onClick={() => setOfferIds((prev) => moveItem(prev, index, -1))}
                              aria-label={`Move ${product.name} up`}
                              className="cursor-pointer rounded border border-[#e5e5e0] bg-white px-2 py-1 text-[12px] hover:bg-[#f0f0ec] disabled:opacity-35 dark:border-[#2a2f2c] dark:bg-[#181b19] dark:text-[#f1f2ee]"
                            >
                              ↑
                            </button>
                            <button
                              type="button"
                              disabled={index === offerProducts.length - 1}
                              onClick={() => setOfferIds((prev) => moveItem(prev, index, 1))}
                              aria-label={`Move ${product.name} down`}
                              className="cursor-pointer rounded border border-[#e5e5e0] bg-white px-2 py-1 text-[12px] hover:bg-[#f0f0ec] disabled:opacity-35 dark:border-[#2a2f2c] dark:bg-[#181b19] dark:text-[#f1f2ee]"
                            >
                              ↓
                            </button>
                            <button
                              type="button"
                              onClick={() => setOfferIds((prev) => prev.filter((id) => id !== product.id))}
                              className="cursor-pointer rounded border border-[#fecaca] bg-[#fef2f2] px-2 py-1 text-[11px] font-medium text-[#991b1b] hover:bg-[#fee2e2] dark:border-[#7f1d1d] dark:bg-[#2b1414] dark:text-[#fca5a5]"
                            >
                              Remove
                            </button>
                          </div>
                        </div>

                        <div className="mt-2.5 flex flex-wrap items-center gap-2 pl-9">
                          <label className="text-[12px] text-[#5c615a] dark:text-[#9aa097]">
                            Original / MRP (₹):
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="1"
                            value={compareAtDrafts[product.id] ?? ''}
                            onChange={(e) =>
                              setCompareAtDrafts((prev) => ({
                                ...prev,
                                [product.id]: e.target.value,
                              }))
                            }
                            placeholder="e.g. 999"
                            className="w-28 rounded-md border border-[#d6d6d0] bg-white px-2.5 py-1 text-[12px] text-[#171916] outline-none focus:border-[#1c4532] dark:border-[#303632] dark:bg-[#181b19] dark:text-[#f1f2ee]"
                          />
                          {draftRaw !== '' && (
                            <button
                              type="button"
                              onClick={() =>
                                setCompareAtDrafts((prev) => ({ ...prev, [product.id]: '' }))
                              }
                              className="cursor-pointer text-[11px] text-[#5c615a] hover:underline dark:text-[#9aa097]"
                            >
                              Clear MRP
                            </button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Available Products Picker */}
            <section className="rounded-xl border border-[#e5e5e0] bg-white p-5 dark:border-[#2a2f2c] dark:bg-[#181b19]">
              <h3 className="mb-3 text-[14px] font-semibold text-[#171916] dark:text-[#f1f2ee]">
                Add Products to Offers
              </h3>
              <input
                type="search"
                value={offerSearch}
                onChange={(e) => setOfferSearch(e.target.value)}
                placeholder="Search by product name, SKU, or category..."
                className="mb-3 w-full rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-[13px] text-[#171916] outline-none focus:border-[#1c4532] dark:border-[#303632] dark:bg-[#121513] dark:text-[#f1f2ee]"
              />
              <ul className="max-h-[480px] space-y-2 overflow-y-auto pr-1">
                {availableForOffers.map((product) => {
                  const pct = getDiscountPercent(product.price, product.compare_at_price);
                  return (
                    <li
                      key={product.id}
                      className="flex items-center gap-3 rounded-lg border border-[#ecece7] p-2.5 dark:border-[#262b28]"
                    >
                      {product.image_url ? (
                        <img
                          src={product.image_url}
                          alt={product.name}
                          className="h-10 w-10 shrink-0 rounded-md object-cover"
                        />
                      ) : (
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[#f2ede3] text-[10px] font-medium text-[#8c6c2d]">
                          N/A
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-medium text-[#171916] dark:text-[#f1f2ee]">
                          {product.name}
                        </p>
                        <p className="text-[12px] text-[#5c615a] dark:text-[#9aa097]">
                          {formatPrice(product.price)}
                          {pct > 0 ? ` · ${pct}% off` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setOfferIds((prev) => [...prev, product.id])}
                        className="shrink-0 cursor-pointer rounded-md border border-[#1c4532] px-2.5 py-1 text-[12px] font-medium text-[#1c4532] hover:bg-[#1c4532] hover:text-white dark:border-[#4a8d6c] dark:text-[#86efac]"
                      >
                        + Add
                      </button>
                    </li>
                  );
                })}
                {availableForOffers.length === 0 && (
                  <li className="py-6 text-center text-[13px] text-[#5c615a] dark:text-[#9aa097]">
                    No matching products available.
                  </li>
                )}
              </ul>
            </section>
          </div>
        </div>
      )}

      {/* TAB 3: CATEGORIES & TOP ORDER */}
      {activeTab === 'categories' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#e5e5e0] bg-white p-5 dark:border-[#2a2f2c] dark:bg-[#181b19]">
            <div>
              <h2 className="text-[16px] font-semibold text-[#171916] dark:text-[#f1f2ee]">
                Category Images &amp; Order
              </h2>
              <p className="mt-1 text-[13px] text-[#5c615a] dark:text-[#9aa097]">
                Category <strong>#1</strong> appears first on the homepage <strong>Shop by Category</strong> section, the header menu, and the products filter sidebar. Upload a custom image (JPG, PNG, or WebP up to 5 MB) or paste an image URL.
              </p>
            </div>
            <button
              type="button"
              disabled={isPending || uploadingCatId !== null}
              onClick={handleSaveCategories}
              className="inline-flex min-h-10 cursor-pointer items-center rounded-lg bg-[#1c4532] px-5 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#153526] disabled:opacity-60 dark:bg-[#3d7a5c]"
            >
              {isPending ? 'Saving...' : 'Save Categories'}
            </button>
          </div>

          <ul className="space-y-3">
            {categoryList.map((category, index) => (
              <li
                key={category.id}
                className="flex flex-col gap-4 rounded-xl border border-[#e5e5e0] bg-white p-4 sm:flex-row sm:items-center dark:border-[#2a2f2c] dark:bg-[#181b19]"
              >
                <div className="flex items-center gap-3 sm:w-56 sm:shrink-0">
                  <span className="font-mono-num w-7 shrink-0 text-center text-[13px] font-semibold text-[#8c6c2d]">
                    #{index + 1}
                  </span>
                  {category.image_url ? (
                    <img
                      src={category.image_url}
                      alt={category.name}
                      className="h-16 w-16 shrink-0 rounded-lg border border-[#e5e5e0] object-cover dark:border-[#2a2f2c]"
                    />
                  ) : (
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg border border-dashed border-[#c7c9c2] bg-[#f2ede3] text-lg font-semibold text-[#8c6c2d] dark:border-[#3c433e]">
                      {category.name.trim().slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-semibold text-[#171916] dark:text-[#f1f2ee]">
                      {category.name}
                    </p>
                    <p className="text-[12px] text-[#5c615a] dark:text-[#9aa097]">
                      {category.product_count} product{category.product_count === 1 ? '' : 's'}
                    </p>
                  </div>
                </div>

                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <input
                    type="url"
                    value={category.image_url ?? ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCategoryList((prev) =>
                        prev.map((c) => (c.id === category.id ? { ...c, image_url: val } : c))
                      );
                    }}
                    placeholder="Paste image URL (https://...) or upload a file"
                    className="w-full rounded-lg border border-[#d6d6d0] bg-white px-3 py-2 text-[13px] text-[#171916] outline-none focus:border-[#1c4532] dark:border-[#303632] dark:bg-[#121513] dark:text-[#f1f2ee]"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex cursor-pointer items-center rounded-md border border-[#1c4532] px-3 py-1 text-[12px] font-medium text-[#1c4532] hover:bg-[#1c4532] hover:text-white dark:border-[#4a8d6c] dark:text-[#86efac]">
                      {uploadingCatId === category.id ? 'Uploading...' : 'Upload image'}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        disabled={uploadingCatId !== null}
                        className="sr-only"
                        onChange={(e) => {
                          const file = e.target.files?.[0] ?? null;
                          e.target.value = '';
                          void handleCategoryUpload(category, file);
                        }}
                      />
                    </label>
                    {category.image_url && (
                      <button
                        type="button"
                        onClick={() =>
                          setCategoryList((prev) =>
                            prev.map((c) => (c.id === category.id ? { ...c, image_url: null } : c))
                          )
                        }
                        className="cursor-pointer rounded-md border border-[#e5e5e0] px-2.5 py-1 text-[12px] text-[#5c615a] hover:bg-[#f4f3ef] dark:border-[#2a2f2c] dark:text-[#9aa097]"
                      >
                        Clear image
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => setCategoryList((prev) => moveToTop(prev, index))}
                    className="cursor-pointer rounded-md border border-[#e5e5e0] bg-white px-2.5 py-1.5 text-[12px] font-medium text-[#171916] hover:bg-[#f0f0ec] disabled:opacity-35 dark:border-[#2a2f2c] dark:bg-[#121513] dark:text-[#f1f2ee]"
                  >
                    Move to top
                  </button>
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => setCategoryList((prev) => moveItem(prev, index, -1))}
                    aria-label={`Move ${category.name} up`}
                    className="cursor-pointer rounded-md border border-[#e5e5e0] bg-white px-2.5 py-1.5 text-[13px] hover:bg-[#f0f0ec] disabled:opacity-35 dark:border-[#2a2f2c] dark:bg-[#121513] dark:text-[#f1f2ee]"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    disabled={index === categoryList.length - 1}
                    onClick={() => setCategoryList((prev) => moveItem(prev, index, 1))}
                    aria-label={`Move ${category.name} down`}
                    className="cursor-pointer rounded-md border border-[#e5e5e0] bg-white px-2.5 py-1.5 text-[13px] hover:bg-[#f0f0ec] disabled:opacity-35 dark:border-[#2a2f2c] dark:bg-[#121513] dark:text-[#f1f2ee]"
                  >
                    ↓
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
