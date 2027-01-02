'use server';

import { revalidatePath } from 'next/cache';
import { createClient as createServiceClient } from '@supabase/supabase-js';
import { requireStoreAdmin } from '@/lib/admin/authorization';
import {
  STOREFRONT_DISPLAY_SETTINGS_KEY,
  parseStorefrontDisplayConfig,
} from '@/lib/storefront-display';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HSN_PATTERN = /^\d{2,10}$/;

export type BulkProductEditInput = {
  productIds: string[];
  priceMode: 'keep' | 'set' | 'increase_pct' | 'decrease_pct' | 'increase_flat' | 'decrease_flat';
  priceValue?: number;
  stockMode: 'keep' | 'set' | 'adjust';
  stockValue?: number;
  visibility: 'keep' | 'active' | 'hidden';
  featured: 'keep' | 'yes' | 'no';
  categoryId: 'keep' | 'none' | string;
  hsnCode?: string;
  taxRate?: number | null;
};

export type BulkProductEditResult = {
  ok: boolean;
  updatedCount?: number;
  warning?: string;
  error?: string;
};

export type InlineProductUpdateInput = {
  id: string;
  name: string;
  sku: string | null;
  price: number;
  compare_at_price: number | null;
  stock_quantity: number;
  category_id: string | null;
  is_active: boolean;
  is_featured: boolean;
  hsn_code: string | null;
  gst_rate: number | null;
};

export type ProductVariantInput = {
  id?: string;
  product_id: string;
  name: string;
  sku?: string | null;
  price?: number | null;
  stock_quantity: number;
  attributes?: Record<string, string>;
  is_active: boolean;
};

export type ProductVariantResult = {
  ok: boolean;
  variant?: {
    id: string;
    product_id: string;
    name: string;
    sku: string | null;
    price: number | null;
    stock_quantity: number;
    attributes: Record<string, string>;
    is_active: boolean;
  };
  error?: string;
};

export type AdminProductImageRow = {
  id: string;
  product_id: string;
  url: string;
  alt_text: string | null;
  position: number;
};

export type ProductImageResult = {
  ok: boolean;
  image?: AdminProductImageRow;
  images?: AdminProductImageRow[];
  error?: string;
};

export type ProductDescriptionResult = {
  ok: boolean;
  product?: {
    id: string;
    description: string | null;
  };
  error?: string;
};

const MAX_DESCRIPTION_LENGTH = 10000;

function revalidateCatalog() {
  revalidatePath('/admin/products');
  revalidatePath('/admin/display');
  revalidatePath('/products');
  revalidatePath('/api/catalog');
  revalidatePath('/');
  revalidatePath('/product/[slug]', 'page');
}

async function syncFeaturedDisplayFromProductFlags(
  fallbackClient: Awaited<ReturnType<typeof requireStoreAdmin>>,
  changes: Array<{ id: string; is_featured: boolean }>
) {
  if (changes.length === 0) return;
  try {
    const serviceUrl = String(process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
    const serviceKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
    const db =
      serviceUrl.startsWith('https://') && serviceKey && !/placeholder/i.test(serviceKey)
        ? createServiceClient(serviceUrl, serviceKey, {
            auth: { persistSession: false, autoRefreshToken: false },
          })
        : fallbackClient;

    const { data, error } = await db
      .from('store_settings')
      .select('value')
      .eq('key', STOREFRONT_DISPLAY_SETTINGS_KEY)
      .maybeSingle();
    if (error || !data?.value) return;

    const current = parseStorefrontDisplayConfig(data.value);
    if (!current.featured_configured) return;

    const changeMap = new Map(changes.map((c) => [c.id, c.is_featured]));
    const nextIds = current.featured_product_ids.filter((id) => changeMap.get(id) !== false);
    const existingSet = new Set(nextIds);
    for (const c of changes) {
      if (c.is_featured && !existingSet.has(c.id)) {
        nextIds.push(c.id);
        existingSet.add(c.id);
      }
    }

    await db.from('store_settings').upsert(
      {
        key: STOREFRONT_DISPLAY_SETTINGS_KEY,
        value: {
          ...current,
          featured_product_ids: nextIds,
          featured_configured: true,
        },
      },
      { onConflict: 'key' }
    );
  } catch {
    // Non-fatal: products.is_featured was already saved.
  }
}

function validateInlineRow(row: InlineProductUpdateInput): string | null {
  if (!UUID_PATTERN.test(row.id)) return 'Invalid product ID.';
  if (!row.name || row.name.trim().length === 0 || row.name.trim().length > 200) {
    return 'Product name must be 1 to 200 characters.';
  }
  if (!Number.isFinite(row.price) || row.price < 0 || row.price > 99999999.99) {
    return `Invalid price for "${row.name}".`;
  }
  if (
    row.compare_at_price !== null &&
    (!Number.isFinite(row.compare_at_price) ||
      row.compare_at_price < 0 ||
      row.compare_at_price > 99999999.99)
  ) {
    return `Invalid MRP / compare-at price for "${row.name}".`;
  }
  if (!Number.isInteger(row.stock_quantity) || row.stock_quantity < 0 || row.stock_quantity > 1000000) {
    return `Stock must be a non-negative whole number for "${row.name}".`;
  }
  if (row.category_id !== null && !UUID_PATTERN.test(row.category_id)) {
    return `Invalid category for "${row.name}".`;
  }
  const hsn = row.hsn_code?.trim() || '';
  if (hsn && !HSN_PATTERN.test(hsn)) {
    return `HSN code must be 2 to 10 digits for "${row.name}".`;
  }
  if (row.gst_rate !== null && (!Number.isFinite(row.gst_rate) || row.gst_rate < 0 || row.gst_rate > 100)) {
    return `GST tax rate (%) must be 0 to 100 for "${row.name}".`;
  }
  return null;
}

export async function updateProductInline(
  row: InlineProductUpdateInput
): Promise<BulkProductEditResult> {
  return saveProductBatchEdits([row]);
}

export async function saveProductBatchEdits(
  rows: InlineProductUpdateInput[]
): Promise<BulkProductEditResult> {
  if (!Array.isArray(rows) || rows.length === 0) {
    return { ok: false, error: 'No product changes to save.' };
  }
  if (rows.length > 200) {
    return { ok: false, error: 'Save up to 200 edited products at a time.' };
  }

  for (const row of rows) {
    const err = validateInlineRow(row);
    if (err) return { ok: false, error: err };
  }

  try {
    const supabase = await requireStoreAdmin();
    const erpUpserts: Array<{ product_id: string; hsn_code?: string | null; gst_rate?: number | null }> = [];

    for (const row of rows) {
      const { error } = await supabase
        .from('products')
        .update({
          name: row.name.trim(),
          sku: row.sku?.trim() || null,
          price: Math.round(row.price * 100) / 100,
          compare_at_price:
            row.compare_at_price !== null
              ? Math.round(row.compare_at_price * 100) / 100
              : null,
          stock_quantity: row.stock_quantity,
          category_id: row.category_id,
          is_active: Boolean(row.is_active),
          is_featured: Boolean(row.is_featured),
        })
        .eq('id', row.id);

      if (error) {
        return { ok: false, error: `Unable to save "${row.name}": ${error.message}` };
      }

      if (row.hsn_code !== null || row.gst_rate !== null) {
        erpUpserts.push({
          product_id: row.id,
          hsn_code: row.hsn_code?.trim() || null,
          gst_rate: row.gst_rate,
        });
      }
    }

    let warning: string | undefined;
    if (erpUpserts.length > 0) {
      const { error: metaError } = await supabase
        .from('erp_product_inventory')
        .upsert(erpUpserts, { onConflict: 'product_id' });
      if (metaError) {
        warning =
          metaError.code === '42P01' || metaError.code === 'PGRST205'
            ? 'Core fields saved. HSN / tax rates were saved locally because the ERP database migration is not yet applied.'
            : `Core fields saved, but HSN / tax rate sync reported: ${metaError.message}`;
      }
    }

    await syncFeaturedDisplayFromProductFlags(
      supabase,
      rows.map((row) => ({ id: row.id, is_featured: Boolean(row.is_featured) }))
    );

    revalidateCatalog();
    return {
      ok: true,
      updatedCount: rows.length,
      ...(warning ? { warning } : {}),
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Administrator authorization failed.',
    };
  }
}

export async function saveProductVariant(
  input: ProductVariantInput
): Promise<ProductVariantResult> {
  if (!UUID_PATTERN.test(input.product_id)) {
    return { ok: false, error: 'Invalid product ID.' };
  }
  if (input.id && !UUID_PATTERN.test(input.id)) {
    return { ok: false, error: 'Invalid variant ID.' };
  }
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (!name || name.length > 120) {
    return { ok: false, error: 'Variation name must be 1 to 120 characters (e.g. 6 Inch, Pack of 2).' };
  }
  const price =
    input.price === undefined || input.price === null || Number.isNaN(Number(input.price))
      ? null
      : Math.round(Number(input.price) * 100) / 100;
  if (price !== null && (price < 0 || price > 99999999.99)) {
    return { ok: false, error: 'Variation price must be non-negative.' };
  }
  const stock = Number(input.stock_quantity);
  if (!Number.isInteger(stock) || stock < 0 || stock > 1000000) {
    return { ok: false, error: 'Variation stock must be a non-negative whole number.' };
  }

  const cleanAttributes: Record<string, string> = {};
  if (input.attributes && typeof input.attributes === 'object') {
    for (const [k, v] of Object.entries(input.attributes)) {
      const ck = k.trim().slice(0, 40);
      const cv = String(v ?? '').trim().slice(0, 80);
      if (ck && cv) cleanAttributes[ck] = cv;
    }
  }

  try {
    const supabase = await requireStoreAdmin();
    const record = {
      product_id: input.product_id,
      name,
      sku: input.sku?.trim() || null,
      price,
      stock_quantity: stock,
      attributes: cleanAttributes,
      is_active: Boolean(input.is_active),
    };

    const query = input.id
      ? supabase
          .from('product_variants')
          .update(record)
          .eq('id', input.id)
          .eq('product_id', input.product_id)
      : supabase.from('product_variants').insert(record);

    const { data, error } = await query
      .select('id, product_id, name, sku, price, stock_quantity, attributes, is_active')
      .single();

    if (error || !data) {
      return { ok: false, error: error?.message || 'Unable to save product variation.' };
    }

    revalidateCatalog();
    return {
      ok: true,
      variant: {
        id: data.id,
        product_id: data.product_id,
        name: data.name,
        sku: data.sku,
        price: data.price !== null && data.price !== undefined ? Number(data.price) : null,
        stock_quantity: Number(data.stock_quantity || 0),
        attributes:
          data.attributes && typeof data.attributes === 'object' && !Array.isArray(data.attributes)
            ? (data.attributes as Record<string, string>)
            : {},
        is_active: Boolean(data.is_active),
      },
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Administrator authorization failed.',
    };
  }
}

export async function deleteProductVariant(variantId: string): Promise<{ ok: boolean; error?: string }> {
  if (!UUID_PATTERN.test(variantId)) {
    return { ok: false, error: 'Invalid variant ID.' };
  }
  try {
    const supabase = await requireStoreAdmin();
    const { error } = await supabase.from('product_variants').delete().eq('id', variantId);
    if (error) {
      return { ok: false, error: `Unable to delete variation: ${error.message}` };
    }
    revalidateCatalog();
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Administrator authorization failed.',
    };
  }
}

export async function bulkUpdateProducts(
  input: BulkProductEditInput
): Promise<BulkProductEditResult> {
  if (!Array.isArray(input.productIds) || input.productIds.length === 0) {
    return { ok: false, error: 'Select at least one product to edit.' };
  }
  if (input.productIds.length > 200) {
    return { ok: false, error: 'You can bulk edit up to 200 products at a time.' };
  }
  const productIds = [...new Set(input.productIds)];
  if (productIds.some((id) => typeof id !== 'string' || !UUID_PATTERN.test(id))) {
    return { ok: false, error: 'One or more selected products are invalid.' };
  }

  const hasPriceChange = input.priceMode !== 'keep';
  const hasStockChange = input.stockMode !== 'keep';
  const hasVisibilityChange = input.visibility !== 'keep';
  const hasFeaturedChange = input.featured !== 'keep';
  const hasCategoryChange = input.categoryId !== 'keep';
  const hsnCode = typeof input.hsnCode === 'string' ? input.hsnCode.trim() : '';
  const hasHsnChange = hsnCode.length > 0;
  const hasTaxChange = input.taxRate !== undefined && input.taxRate !== null;

  if (
    !hasPriceChange &&
    !hasStockChange &&
    !hasVisibilityChange &&
    !hasFeaturedChange &&
    !hasCategoryChange &&
    !hasHsnChange &&
    !hasTaxChange
  ) {
    return { ok: false, error: 'Choose at least one field to update.' };
  }

  try {
    const supabase = await requireStoreAdmin();
    const staticPatch: Record<string, unknown> = {};
    if (hasVisibilityChange) staticPatch.is_active = input.visibility === 'active';
    if (hasFeaturedChange) staticPatch.is_featured = input.featured === 'yes';
    if (hasCategoryChange) {
      staticPatch.category_id = input.categoryId === 'none' ? null : input.categoryId;
    }
    if (hasPriceChange && input.priceMode === 'set') {
      staticPatch.price = Math.round(Number(input.priceValue) * 100) / 100;
    }
    if (hasStockChange && input.stockMode === 'set') {
      staticPatch.stock_quantity = Number(input.stockValue);
    }

    if (Object.keys(staticPatch).length > 0) {
      const { error } = await supabase.from('products').update(staticPatch).in('id', productIds);
      if (error) return { ok: false, error: error.message };
    }

    if (hasHsnChange || hasTaxChange) {
      const erpRows = productIds.map((product_id) => ({
        product_id,
        ...(hasHsnChange ? { hsn_code: hsnCode } : {}),
        ...(hasTaxChange ? { gst_rate: Number(input.taxRate) } : {}),
      }));
      await supabase.from('erp_product_inventory').upsert(erpRows, { onConflict: 'product_id' });
    }

    if (hasFeaturedChange) {
      await syncFeaturedDisplayFromProductFlags(
        supabase,
        productIds.map((id) => ({ id, is_featured: input.featured === 'yes' }))
      );
    }

    revalidateCatalog();
    return { ok: true, updatedCount: productIds.length };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Administrator authorization failed.',
    };
  }
}

const MAX_PRODUCT_IMAGES = 10;

function isSafeProductImageUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function extractProductImageStoragePath(url: string): string | null {
  const marker = '/storage/v1/object/public/product-images/';
  const index = url.indexOf(marker);
  if (index === -1) return null;
  const raw = decodeURIComponent(url.slice(index + marker.length).split('?')[0] ?? '');
  if (!raw || raw.includes('..') || raw.startsWith('/')) return null;
  return raw;
}

async function fetchOrderedProductImages(
  supabase: Awaited<ReturnType<typeof requireStoreAdmin>>,
  productId: string
): Promise<AdminProductImageRow[]> {
  const { data } = await supabase
    .from('product_images')
    .select('id, product_id, url, alt_text, position')
    .eq('product_id', productId)
    .order('position', { ascending: true })
    .order('created_at', { ascending: true });

  return ((data ?? []) as AdminProductImageRow[]).map((row) => ({
    id: row.id,
    product_id: row.product_id,
    url: row.url,
    alt_text: row.alt_text ?? null,
    position: Number(row.position ?? 0),
  }));
}

export async function addProductImage(input: {
  product_id: string;
  url: string;
  alt_text?: string | null;
  position?: number;
}): Promise<ProductImageResult> {
  if (!UUID_PATTERN.test(input.product_id)) {
    return { ok: false, error: 'Invalid product ID.' };
  }
  const url = typeof input.url === 'string' ? input.url.trim() : '';
  if (!isSafeProductImageUrl(url)) {
    return { ok: false, error: 'Enter a valid http(s) or relative image URL.' };
  }
  const altText =
    typeof input.alt_text === 'string' && input.alt_text.trim()
      ? input.alt_text.trim().slice(0, 300)
      : null;

  try {
    const supabase = await requireStoreAdmin();
    const existing = await fetchOrderedProductImages(supabase, input.product_id);
    if (existing.length >= MAX_PRODUCT_IMAGES) {
      return { ok: false, error: `Maximum ${MAX_PRODUCT_IMAGES} images allowed per product.` };
    }

    const position =
      typeof input.position === 'number' && Number.isInteger(input.position) && input.position >= 0
        ? Math.min(input.position, existing.length)
        : existing.length;

    const { data, error } = await supabase
      .from('product_images')
      .insert({
        product_id: input.product_id,
        url,
        alt_text: altText,
        position,
      })
      .select('id, product_id, url, alt_text, position')
      .single();

    if (error || !data) {
      return { ok: false, error: error?.message || 'Unable to save product image.' };
    }

    revalidateCatalog();
    return {
      ok: true,
      image: {
        id: data.id,
        product_id: data.product_id,
        url: data.url,
        alt_text: data.alt_text ?? null,
        position: Number(data.position ?? position),
      },
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Administrator authorization failed.',
    };
  }
}

export async function updateProductImage(input: {
  id: string;
  product_id: string;
  url?: string;
  alt_text?: string | null;
}): Promise<ProductImageResult> {
  if (!UUID_PATTERN.test(input.id) || !UUID_PATTERN.test(input.product_id)) {
    return { ok: false, error: 'Invalid image or product ID.' };
  }

  const patch: { url?: string; alt_text?: string | null } = {};
  if (input.url !== undefined) {
    const url = input.url.trim();
    if (!isSafeProductImageUrl(url)) {
      return { ok: false, error: 'Enter a valid http(s) or relative image URL.' };
    }
    patch.url = url;
  }
  if (input.alt_text !== undefined) {
    patch.alt_text =
      typeof input.alt_text === 'string' && input.alt_text.trim()
        ? input.alt_text.trim().slice(0, 300)
        : null;
  }

  if (Object.keys(patch).length === 0) {
    return { ok: false, error: 'No image changes to save.' };
  }

  try {
    const supabase = await requireStoreAdmin();
    const { data, error } = await supabase
      .from('product_images')
      .update(patch)
      .eq('id', input.id)
      .eq('product_id', input.product_id)
      .select('id, product_id, url, alt_text, position')
      .single();

    if (error || !data) {
      return { ok: false, error: error?.message || 'Unable to update product image.' };
    }

    revalidateCatalog();
    return {
      ok: true,
      image: {
        id: data.id,
        product_id: data.product_id,
        url: data.url,
        alt_text: data.alt_text ?? null,
        position: Number(data.position ?? 0),
      },
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Administrator authorization failed.',
    };
  }
}

export async function reorderProductImages(input: {
  product_id: string;
  orderedIds: string[];
}): Promise<ProductImageResult> {
  if (!UUID_PATTERN.test(input.product_id)) {
    return { ok: false, error: 'Invalid product ID.' };
  }
  if (
    !Array.isArray(input.orderedIds) ||
    input.orderedIds.length === 0 ||
    input.orderedIds.length > MAX_PRODUCT_IMAGES ||
    input.orderedIds.some((id) => typeof id !== 'string' || !UUID_PATTERN.test(id))
  ) {
    return { ok: false, error: 'Invalid image order.' };
  }

  try {
    const supabase = await requireStoreAdmin();
    const uniqueIds = [...new Set(input.orderedIds)];

    for (let position = 0; position < uniqueIds.length; position++) {
      const { error } = await supabase
        .from('product_images')
        .update({ position })
        .eq('id', uniqueIds[position])
        .eq('product_id', input.product_id);

      if (error) {
        return { ok: false, error: `Unable to reorder images: ${error.message}` };
      }
    }

    const images = await fetchOrderedProductImages(supabase, input.product_id);
    revalidateCatalog();
    return { ok: true, images };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Administrator authorization failed.',
    };
  }
}

export async function deleteProductImage(input: {
  id: string;
  product_id: string;
}): Promise<ProductImageResult> {
  if (!UUID_PATTERN.test(input.id) || !UUID_PATTERN.test(input.product_id)) {
    return { ok: false, error: 'Invalid image or product ID.' };
  }

  try {
    const supabase = await requireStoreAdmin();
    const { data: existing, error: fetchError } = await supabase
      .from('product_images')
      .select('id, url')
      .eq('id', input.id)
      .eq('product_id', input.product_id)
      .maybeSingle();

    if (fetchError || !existing) {
      return { ok: false, error: fetchError?.message || 'Image not found.' };
    }

    const { error: deleteError } = await supabase
      .from('product_images')
      .delete()
      .eq('id', input.id)
      .eq('product_id', input.product_id);

    if (deleteError) {
      return { ok: false, error: `Unable to delete image: ${deleteError.message}` };
    }

    const storagePath = extractProductImageStoragePath(existing.url);
    if (storagePath) {
      await supabase.storage.from('product-images').remove([storagePath]);
    }

    const remaining = await fetchOrderedProductImages(supabase, input.product_id);
    for (let position = 0; position < remaining.length; position++) {
      if (remaining[position].position !== position) {
        await supabase
          .from('product_images')
          .update({ position })
          .eq('id', remaining[position].id)
          .eq('product_id', input.product_id);
        remaining[position] = { ...remaining[position], position };
      }
    }

    revalidateCatalog();
    return { ok: true, images: remaining };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Administrator authorization failed.',
    };
  }
}

export async function updateProductDescription(input: {
  id: string;
  description: string | null;
}): Promise<ProductDescriptionResult> {
  if (!input || typeof input.id !== 'string' || !UUID_PATTERN.test(input.id)) {
    return { ok: false, error: 'Invalid product ID.' };
  }
  if (input.description !== null && typeof input.description !== 'string') {
    return { ok: false, error: 'Description must be plain text.' };
  }

  const trimmed = typeof input.description === 'string' ? input.description.trim() : '';
  if (trimmed.length > MAX_DESCRIPTION_LENGTH) {
    return {
      ok: false,
      error: `Description must be ${MAX_DESCRIPTION_LENGTH.toLocaleString('en-IN')} characters or fewer.`,
    };
  }

  const normalizedDescription = trimmed.length > 0 ? trimmed : null;

  try {
    const supabase = await requireStoreAdmin();
    const { data, error } = await supabase
      .from('products')
      .update({ description: normalizedDescription })
      .eq('id', input.id)
      .select('id, description')
      .single();

    if (error || !data) {
      return {
        ok: false,
        error: error?.message || 'Unable to update product description.',
      };
    }

    revalidateCatalog();
    return {
      ok: true,
      product: {
        id: data.id,
        description: data.description ?? null,
      },
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Administrator authorization failed.',
    };
  }
}
