'use server';

import { revalidatePath } from 'next/cache';
import { createClient as createServiceClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import {
  STOREFRONT_DISPLAY_SETTINGS_KEY,
  isSafeDisplayImageUrl,
  parseStorefrontDisplayConfig,
  type OfferDisplayMode,
  type StorefrontDisplayConfig,
} from '@/lib/storefront-display';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type DisplayActionResult = {
  ok: boolean;
  message?: string;
  warning?: string;
  error?: string;
  display?: StorefrontDisplayConfig;
};

async function requireStoreAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    throw new Error('Authentication required. Please sign in as an administrator.');
  }

  const { data: isAdmin, error: adminError } = await supabase.rpc('is_store_admin');
  if (adminError || isAdmin !== true) {
    throw new Error('Administrator authorization required.');
  }

  return supabase;
}

function getSettingsDb(fallbackClient: Awaited<ReturnType<typeof requireStoreAdmin>>) {
  const serviceUrl = String(process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
  const serviceKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (serviceUrl.startsWith('https://') && serviceKey && !/placeholder/i.test(serviceKey)) {
    return createServiceClient(serviceUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return fallbackClient;
}

async function readCurrentDisplay(
  db: ReturnType<typeof getSettingsDb>
): Promise<StorefrontDisplayConfig> {
  const { data } = await db
    .from('store_settings')
    .select('value')
    .eq('key', STOREFRONT_DISPLAY_SETTINGS_KEY)
    .maybeSingle();
  return parseStorefrontDisplayConfig(data?.value);
}

async function writeDisplay(
  db: ReturnType<typeof getSettingsDb>,
  nextConfig: StorefrontDisplayConfig
) {
  const { data, error } = await db
    .from('store_settings')
    .upsert(
      {
        key: STOREFRONT_DISPLAY_SETTINGS_KEY,
        value: nextConfig,
      },
      { onConflict: 'key' }
    )
    .select('key')
    .single();
  if (error || !data) {
    throw new Error(
      `Unable to save storefront display settings: ${error?.message || 'permission denied or no row updated'}`
    );
  }
}

function revalidateStorefront() {
  revalidatePath('/');
  revalidatePath('/products');
  revalidatePath('/api/catalog');
  revalidatePath('/admin/display');
  revalidatePath('/admin/products');
}

function sanitizeIdList(ids: unknown, requireUuid: boolean): string[] {
  if (!Array.isArray(ids)) return [];
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const raw of ids) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    if (requireUuid && !UUID_PATTERN.test(trimmed)) continue;
    seen.add(trimmed);
    clean.push(trimmed);
  }
  return clean;
}

export async function saveFeaturedProducts(
  orderedProductIds: string[]
): Promise<DisplayActionResult> {
  const cleanIds = sanitizeIdList(orderedProductIds, true);

  try {
    const adminClient = await requireStoreAdmin();
    const db = getSettingsDb(adminClient);
    const current = await readCurrentDisplay(db);

    const nextConfig: StorefrontDisplayConfig = {
      ...current,
      featured_product_ids: cleanIds,
      featured_configured: true,
    };

    // Keep products.is_featured in sync first so changes apply immediately even
    // if store_settings RLS migration has not been run yet.
    const { data: allProducts, error: fetchProductsError } = await db
      .from('products')
      .select('id, is_featured');
    if (fetchProductsError) {
      return {
        ok: false,
        error: `Unable to load products to update featured flags: ${fetchProductsError.message}`,
      };
    }

    let changedFlags = false;
    if (Array.isArray(allProducts)) {
      const desiredSet = new Set(cleanIds);
      const toEnable: string[] = [];
      const toDisable: string[] = [];
      for (const row of allProducts as Array<{ id: string; is_featured: boolean }>) {
        const shouldFeature = desiredSet.has(row.id);
        if (shouldFeature && !row.is_featured) toEnable.push(row.id);
        if (!shouldFeature && row.is_featured) toDisable.push(row.id);
      }
      changedFlags = toEnable.length > 0 || toDisable.length > 0;
      if (toEnable.length > 0) {
        const { error: enableError } = await db
          .from('products')
          .update({ is_featured: true })
          .in('id', toEnable);
        if (enableError) {
          return {
            ok: false,
            error: `Unable to mark products as featured: ${enableError.message}`,
          };
        }
      }
      if (toDisable.length > 0) {
        const { error: disableError } = await db
          .from('products')
          .update({ is_featured: false })
          .in('id', toDisable);
        if (disableError) {
          return {
            ok: false,
            error: `Unable to unmark old featured products: ${disableError.message}`,
          };
        }
      }
    }

    let warning: string | undefined;
    try {
      await writeDisplay(db, nextConfig);
    } catch (settingsError) {
      const detail =
        settingsError instanceof Error ? settingsError.message : 'store_settings write blocked.';
      const sqlHint =
        'Run supabase/migrations/20261230100000_fix_store_settings_rls.sql in your Supabase SQL Editor to enable saving custom product sequence.';
      if (!changedFlags) {
        return {
          ok: false,
          error: `Product sequence could NOT be saved (${detail}). ${sqlHint}`,
        };
      }
      warning = `Featured selection is updated, but the exact sequence could not be saved (${detail}). ${sqlHint}`;
    }

    revalidateStorefront();
    return {
      ok: true,
      message:
        cleanIds.length === 0
          ? 'Featured products cleared.'
          : `Saved ${cleanIds.length} featured product${cleanIds.length === 1 ? '' : 's'}${warning ? '' : ' in your exact sequence'}.`,
      ...(warning ? { warning } : {}),
      display: nextConfig,
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Unable to save featured products.',
    };
  }
}

export async function saveOfferSettings(input: {
  offer_mode: OfferDisplayMode;
  offer_product_ids: string[];
  compare_at_updates?: Array<{ id: string; compare_at_price: number | null }>;
}): Promise<DisplayActionResult> {
  const mode: OfferDisplayMode = input.offer_mode === 'curated' ? 'curated' : 'auto';
  const cleanIds = sanitizeIdList(input.offer_product_ids, true);

  const validUpdates: Array<{ id: string; compare_at_price: number | null }> = [];
  if (Array.isArray(input.compare_at_updates)) {
    for (const item of input.compare_at_updates) {
      if (!item || typeof item.id !== 'string' || !UUID_PATTERN.test(item.id)) continue;
      if (item.compare_at_price === null) {
        validUpdates.push({ id: item.id, compare_at_price: null });
      } else if (
        typeof item.compare_at_price === 'number' &&
        Number.isFinite(item.compare_at_price) &&
        item.compare_at_price >= 0 &&
        item.compare_at_price <= 10000000
      ) {
        validUpdates.push({
          id: item.id,
          compare_at_price: Math.round(item.compare_at_price * 100) / 100,
        });
      } else {
        return { ok: false, error: 'Compare-at price must be a valid non-negative number.' };
      }
    }
  }

  try {
    const adminClient = await requireStoreAdmin();
    const db = getSettingsDb(adminClient);
    const current = await readCurrentDisplay(db);

    for (const patch of validUpdates) {
      const { error } = await db
        .from('products')
        .update({ compare_at_price: patch.compare_at_price })
        .eq('id', patch.id);
      if (error) {
        return { ok: false, error: `Could not update offer pricing: ${error.message}` };
      }
    }

    const nextConfig: StorefrontDisplayConfig = {
      ...current,
      offer_mode: mode,
      offer_product_ids: cleanIds,
    };

    await writeDisplay(db, nextConfig);
    revalidateStorefront();
    return {
      ok: true,
      message:
        mode === 'curated'
          ? `Saved ${cleanIds.length} curated offer product${cleanIds.length === 1 ? '' : 's'}.`
          : 'Offers set to automatically show all discounted products.',
      display: nextConfig,
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Unable to save offer settings.',
    };
  }
}

export async function saveCategoryDisplay(input: {
  category_order_ids: string[];
  categories: Array<{ id: string; slug: string; image_url: string | null }>;
}): Promise<DisplayActionResult> {
  const cleanOrder = sanitizeIdList(input.category_order_ids, false);
  const nextImages: Record<string, string> = {};

  const realCategoryPatches: Array<{ id: string; image_url: string | null }> = [];
  for (const item of Array.isArray(input.categories) ? input.categories : []) {
    if (!item || typeof item.id !== 'string' || !item.id.trim()) continue;
    const rawUrl = typeof item.image_url === 'string' ? item.image_url.trim() : '';
    if (rawUrl && !isSafeDisplayImageUrl(rawUrl)) {
      return { ok: false, error: `Invalid image URL for category "${item.slug || item.id}".` };
    }
    if (rawUrl) {
      nextImages[item.id] = rawUrl;
      if (typeof item.slug === 'string' && item.slug.trim()) {
        nextImages[item.slug.trim()] = rawUrl;
      }
    }
    if (UUID_PATTERN.test(item.id)) {
      realCategoryPatches.push({ id: item.id, image_url: rawUrl || null });
    }
  }

  try {
    const adminClient = await requireStoreAdmin();
    const db = getSettingsDb(adminClient);
    const current = await readCurrentDisplay(db);

    for (const patch of realCategoryPatches) {
      const { error } = await db
        .from('categories')
        .update({ image_url: patch.image_url })
        .eq('id', patch.id);
      if (error) {
        return { ok: false, error: `Could not update category image: ${error.message}` };
      }
    }

    const nextConfig: StorefrontDisplayConfig = {
      ...current,
      category_order_ids: cleanOrder,
      category_images: nextImages,
    };

    await writeDisplay(db, nextConfig);
    revalidateStorefront();
    return {
      ok: true,
      message: 'Category order and images saved.',
      display: nextConfig,
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Unable to save category settings.',
    };
  }
}
