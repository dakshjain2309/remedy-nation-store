import type { Category, Product } from '@/types';

export const STOREFRONT_DISPLAY_SETTINGS_KEY = 'storefront_display';

export type OfferDisplayMode = 'auto' | 'curated';

export interface StorefrontDisplayConfig {
  featured_product_ids: string[];
  featured_configured: boolean;
  offer_product_ids: string[];
  offer_mode: OfferDisplayMode;
  category_order_ids: string[];
  category_images: Record<string, string>;
}

export const EMPTY_STOREFRONT_DISPLAY: StorefrontDisplayConfig = {
  featured_product_ids: [],
  featured_configured: false,
  offer_product_ids: [],
  offer_mode: 'auto',
  category_order_ids: [],
  category_images: {},
};

export function isSafeDisplayImageUrl(raw: string): boolean {
  const value = raw.trim();
  if (!value) return false;
  if (value.startsWith('/') && !value.startsWith('//')) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function sanitizeStringArray(value: unknown, maxItems = 500): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
    if (result.length >= maxItems) break;
  }
  return result;
}

export function parseStorefrontDisplayConfig(raw: unknown): StorefrontDisplayConfig {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return EMPTY_STOREFRONT_DISPLAY;
  }
  const obj = raw as Record<string, unknown>;
  const categoryImages: Record<string, string> = {};
  if (obj.category_images && typeof obj.category_images === 'object' && !Array.isArray(obj.category_images)) {
    for (const [key, value] of Object.entries(obj.category_images as Record<string, unknown>)) {
      if (typeof key === 'string' && key.trim() && typeof value === 'string' && isSafeDisplayImageUrl(value)) {
        categoryImages[key.trim()] = value.trim();
      }
    }
  }

  return {
    featured_product_ids: sanitizeStringArray(obj.featured_product_ids),
    featured_configured: obj.featured_configured === true || Array.isArray(obj.featured_product_ids),
    offer_product_ids: sanitizeStringArray(obj.offer_product_ids),
    offer_mode: obj.offer_mode === 'curated' ? 'curated' : 'auto',
    category_order_ids: sanitizeStringArray(obj.category_order_ids),
    category_images: categoryImages,
  };
}

export function applyStorefrontDisplayToCategories(
  categories: Category[],
  display: StorefrontDisplayConfig
): Category[] {
  const orderMap = new Map<string, number>();
  display.category_order_ids.forEach((id, index) => orderMap.set(id, index));

  return categories
    .map((category, originalIndex) => {
      const overrideImage =
        display.category_images[category.id] ||
        display.category_images[category.slug] ||
        null;
      return {
        category: overrideImage
          ? { ...category, image_url: overrideImage }
          : category,
        rank: orderMap.get(category.id) ?? orderMap.get(category.slug) ?? Number.MAX_SAFE_INTEGER,
        originalIndex,
      };
    })
    .sort((a, b) => a.rank - b.rank || a.originalIndex - b.originalIndex)
    .map((entry) => entry.category);
}

export function getDiscountPercent(price: number, compareAt: number | null): number {
  if (!compareAt || compareAt <= price) return 0;
  return Math.round(((compareAt - price) / compareAt) * 100);
}

export function getFeaturedProductsOrdered(
  products: Product[],
  display: StorefrontDisplayConfig
): Product[] {
  const active = products.filter((p) => p.is_active);
  if (display.featured_configured) {
    const byId = new Map(active.map((p) => [p.id, p]));
    const ordered: Product[] = [];
    for (const id of display.featured_product_ids) {
      const product = byId.get(id);
      if (product) ordered.push(product);
    }
    return ordered;
  }
  return active.filter((p) => p.is_featured);
}

/**
 * Returns only manually curated featured products.
 * When storefront_display has not been saved yet, legacy catalogs where every
 * active product still defaults to is_featured=true return [] until an admin
 * selects a subset.
 */
export function getManualFeaturedProducts(
  products: Product[],
  display: StorefrontDisplayConfig
): Product[] {
  const active = products.filter((p) => p.is_active);
  if (active.length === 0) return [];
  if (display.featured_configured) {
    return getFeaturedProductsOrdered(active, display);
  }
  const flagged = active.filter((p) => p.is_featured);
  if (flagged.length === 0 || flagged.length === active.length) {
    return [];
  }
  return flagged;
}

export function getOfferProductsOrdered(
  products: Product[],
  display: StorefrontDisplayConfig
): Product[] {
  const active = products.filter((p) => p.is_active);
  if (display.offer_mode === 'curated') {
    const byId = new Map(active.map((p) => [p.id, p]));
    const ordered: Product[] = [];
    for (const id of display.offer_product_ids) {
      const product = byId.get(id);
      if (product) ordered.push(product);
    }
    return ordered;
  }
  return [...active]
    .filter((p) => getDiscountPercent(p.price, p.compare_at_price) > 0)
    .sort(
      (a, b) =>
        getDiscountPercent(b.price, b.compare_at_price) -
        getDiscountPercent(a.price, a.compare_at_price)
    );
}
