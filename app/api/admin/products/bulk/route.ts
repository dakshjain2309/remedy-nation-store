import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import {
  createProductWorkbook,
  parseProductWorkbook,
  PRODUCT_IMPORT_BATCH_SIZE,
  ProductWorkbookValidationError,
  type ExportProduct,
  type ExistingProduct,
  type ImportCategory,
} from '@/lib/admin/bulk-products';
import { requireStoreAdmin } from '@/lib/admin/authorization';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const MAX_REQUEST_BYTES = MAX_UPLOAD_BYTES + 64 * 1024;
const PAGE_SIZE = 500;

type ProductRecord = ExistingProduct & {
  description: string | null;
  price: number;
  compare_at_price: number | null;
  stock_quantity: number;
  category_id: string | null;
  type: 'physical' | 'digital';
  digital_file_url: string | null;
  is_active: boolean;
  is_featured: boolean;
};
type CategoryRecord = ImportCategory & { name: string };
type ProductImageRecord = { product_id: string; url: string };
type ProductVariantRecord = {
  id: string;
  product_id: string;
  name: string;
  sku: string | null;
  price: number | null;
  stock_quantity: number;
  attributes: unknown;
  is_active: boolean;
};

export async function GET(request: Request) {
  try {
    const supabase = await requireStoreAdmin();
    const { searchParams } = new URL(request.url);
    const download = searchParams.get('download');

    if (download === 'template') {
      const buffer = await createProductWorkbook();
      return workbookResponse(buffer, 'remedy-nation-products-template.xlsx');
    }
    if (download !== 'export') {
      return NextResponse.json({ error: 'Choose a supported workbook download.' }, { status: 400 });
    }

    const [products, categories, images, variants, erpMetaByProduct] = await Promise.all([
      fetchProducts(supabase),
      fetchCategories(supabase),
      fetchProductImages(supabase),
      fetchProductVariants(supabase),
      fetchProductErpMeta(supabase),
    ]);
    const query = (searchParams.get('q') ?? '').trim().toLocaleLowerCase().slice(0, 100);
    const status = ['active', 'hidden'].includes(searchParams.get('status') ?? '')
      ? searchParams.get('status')
      : 'all';
    const categoryById = new Map(categories.map((category) => [category.id, category.slug]));
    const imagesByProduct = groupBy(images, (image) => image.product_id);
    const variantsByProduct = groupBy(variants, (variant) => variant.product_id);

    const filteredProducts = products.filter((product) => {
      if (status === 'active' && !product.is_active) return false;
      if (status === 'hidden' && product.is_active) return false;
      if (!query) return true;
      return [product.name, product.sku ?? '', product.slug]
        .some((value) => value.toLocaleLowerCase().includes(query));
    });

    const exportProducts: ExportProduct[] = filteredProducts.map((product) => {
      const meta = erpMetaByProduct.get(product.id);
      return {
        ...product,
        hsn_code: meta?.hsn_code ?? '',
        tax_rate: meta?.gst_rate ?? null,
        images: (imagesByProduct.get(product.id) ?? []).map((image) => image.url),
        variants: (variantsByProduct.get(product.id) ?? []).map((variant) => ({
          id: variant.id,
          name: variant.name,
          sku: variant.sku,
          price: variant.price,
          stock_quantity: variant.stock_quantity,
          attributes: parseAttributes(variant.attributes),
          is_active: variant.is_active,
        })),
      };
    });
    const buffer = await createProductWorkbook(exportProducts, categoryById);
    return workbookResponse(buffer, 'remedy-nation-products-export.xlsx');
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request) {
  try {
    const supabase = await requireStoreAdmin();
    const contentLength = Number(request.headers.get('content-length') ?? 0);
    if (contentLength > MAX_REQUEST_BYTES) {
      return NextResponse.json({ error: 'Workbook uploads must be 5 MB or smaller.' }, { status: 413 });
    }

    const formData = await request.formData();
    const mode = formData.get('mode');
    const file = formData.get('file');
    if (mode !== 'preview' && mode !== 'import') {
      return NextResponse.json({ error: 'Choose preview or import.' }, { status: 400 });
    }
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: 'Choose a non-empty .xlsx workbook.' }, { status: 400 });
    }
    if (!file.name.toLowerCase().endsWith('.xlsx') ||
      (file.type && ![
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/octet-stream',
      ].includes(file.type))) {
      return NextResponse.json({ error: 'Only .xlsx workbooks are supported.' }, { status: 415 });
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json({ error: 'Workbook uploads must be 5 MB or smaller.' }, { status: 413 });
    }

    const workbookBytes = await file.arrayBuffer();
    const buffer = new Uint8Array(workbookBytes);
    if (buffer.length < 4 || buffer[0] !== 0x50 || buffer[1] !== 0x4b) {
      return NextResponse.json({ error: 'The file contents are not a valid .xlsx workbook.' }, { status: 415 });
    }

    const autoCreateCategories = formData.get('autoCreateCategories') !== 'false';
    const [products, categories, existingVariants] = await Promise.all([
      fetchProducts(supabase),
      fetchCategories(supabase),
      fetchProductVariants(supabase),
    ]);
    const preview = await parseProductWorkbook(
      workbookBytes,
      products.map(({ id, name, slug, sku }) => ({ id, name, slug, sku })),
      categories,
      existingVariants.map(({ id, product_id, sku }) => ({ id, product_id, sku })),
      { autoCreateCategories }
    );
    if (mode === 'preview') return NextResponse.json({ preview });
    if (!preview.ready) {
      return NextResponse.json({
        error: 'Correct every invalid or conflicting row before importing. No products were changed.',
        preview,
      }, { status: 422 });
    }

    const categoryIdBySlug = new Map(
      categories.map((category) => [category.slug.toLocaleLowerCase(), category.id])
    );
    const createdCategoryNames: string[] = [];
    if (autoCreateCategories && preview.newCategories.length > 0) {
      const toCreate = preview.newCategories.filter(
        (category) => !categoryIdBySlug.has(category.slug.toLowerCase())
      );
      if (toCreate.length > 0) {
        const { error: createCatError } = await supabase
          .from('categories')
          .upsert(
            toCreate.map((category) => ({
              name: category.name,
              slug: category.slug,
              is_active: true,
            })),
            { onConflict: 'slug', ignoreDuplicates: true }
          );
        if (createCatError) {
          return NextResponse.json(
            { error: `Unable to create new categories: ${createCatError.message}` },
            { status: 500 }
          );
        }
        const { data: syncedCategories, error: fetchCatError } = await supabase
          .from('categories')
          .select('id, slug, name')
          .in('slug', toCreate.map((category) => category.slug));
        if (fetchCatError) {
          return NextResponse.json(
            { error: `Unable to load newly created categories: ${fetchCatError.message}` },
            { status: 500 }
          );
        }
        for (const cat of (syncedCategories ?? []) as CategoryRecord[]) {
          categoryIdBySlug.set(cat.slug.toLocaleLowerCase(), cat.id);
        }
        createdCategoryNames.push(...toCreate.map((category) => category.name));
      }
    }

    const erpMetaByRowNumber = new Map<number, { hsn_code?: string; gst_rate?: number }>();
    const rpcRows = preview.payload.map((row) => {
      const { hsn_code, tax_rate, ...productFields } = row.fields;
      const patch: { hsn_code?: string; gst_rate?: number } = {};
      if (typeof hsn_code === 'string' && hsn_code.trim()) {
        patch.hsn_code = hsn_code.trim();
      }
      if (typeof tax_rate === 'number' && Number.isFinite(tax_rate)) {
        patch.gst_rate = tax_rate;
      }
      if (Object.keys(patch).length > 0) {
        erpMetaByRowNumber.set(row.row_number, patch);
      }
      if (row.category_slug) {
        const resolvedId = categoryIdBySlug.get(row.category_slug.toLowerCase());
        if (!resolvedId) {
          throw new Error(`Could not resolve category "${row.category_slug}" for row ${row.row_number}.`);
        }
        productFields.category_id = resolvedId;
      }
      return {
        row_number: row.row_number,
        target_product_id: row.target_product_id,
        sku_key: row.sku_key,
        fields: productFields,
      };
    });

    const results: Array<{ operation?: string; row_number?: number; product_id?: string }> = [];
    let processedRows = 0;

    for (let start = 0; start < rpcRows.length; start += PRODUCT_IMPORT_BATCH_SIZE) {
      const batch = rpcRows.slice(start, start + PRODUCT_IMPORT_BATCH_SIZE);
      const { data, error } = await supabase.rpc('admin_import_products', {
        p_rows: batch,
      });
      if (error) {
        const partialNote =
          processedRows > 0
            ? ` (${processedRows} earlier rows from previous batches were already saved.)`
            : '';
        return NextResponse.json({
          error: `Import stopped on batch ${Math.floor(start / PRODUCT_IMPORT_BATCH_SIZE) + 1}: ${error.message}${partialNote}`,
          totalRows: preview.totalRows,
          failedRows: preview.totalRows - processedRows,
          created: results.filter((r) => r.operation === 'created').length,
          updated: results.filter((r) => r.operation === 'updated').length,
        }, { status: 409 });
      }
      if (!Array.isArray(data) || data.length !== batch.length) {
        return NextResponse.json({
          error: 'Import may have completed, but the server could not verify a batch result. Refresh the product catalog before retrying.',
        }, { status: 500 });
      }
      results.push(
        ...(data as Array<{ operation?: string; row_number?: number; product_id?: string }>)
      );
      processedRows += batch.length;
    }

    const created = results.filter((result) => result.operation === 'created').length;
    const updated = results.filter((result) => result.operation === 'updated').length;
    if (created + updated !== preview.totalRows) {
      return NextResponse.json({
        error: 'Import may have completed, but its counts were inconsistent. Refresh the product catalog before retrying.',
      }, { status: 500 });
    }

    let warning: string | undefined;
    if (erpMetaByRowNumber.size > 0) {
      const erpUpdates = results.flatMap((result) => {
        if (typeof result.row_number !== 'number' || typeof result.product_id !== 'string') return [];
        const patch = erpMetaByRowNumber.get(result.row_number);
        return patch ? [{ product_id: result.product_id, ...patch }] : [];
      });
      if (erpUpdates.length > 0) {
        const { error: metaError } = await supabase
          .from('erp_product_inventory')
          .upsert(erpUpdates, { onConflict: 'product_id' });
        if (metaError) {
          warning = isMissingRelationError(metaError)
            ? 'Products were imported, but HSN codes and tax rates were not saved because the ERP database migration has not been applied yet.'
            : `Products were imported, but some HSN codes / tax rates could not be saved: ${metaError.message}`;
        }
      }
    }

    revalidatePath('/admin/products');
    if (createdCategoryNames.length > 0) {
      revalidatePath('/admin/categories');
    }
    revalidatePath('/products');
    revalidatePath('/');
    revalidatePath('/product/[slug]', 'page');
    return NextResponse.json({
      success: true,
      totalRows: preview.totalRows,
      created,
      updated,
      categoriesCreated: createdCategoryNames.length,
      createdCategoryNames,
      failedRows: 0,
      results,
      ...(warning ? { warning } : {}),
    });
  } catch (error) {
    return handleRouteError(error);
  }
}

async function fetchProducts(supabase: Awaited<ReturnType<typeof requireStoreAdmin>>) {
  const products: ProductRecord[] = [];
  for (let start = 0; ; start += PAGE_SIZE) {
    const { data, error } = await supabase
      .from('products')
      .select('id, name, slug, sku, description, price, compare_at_price, stock_quantity, category_id, type, digital_file_url, is_active, is_featured')
      .order('created_at', { ascending: true })
      .range(start, start + PAGE_SIZE - 1);
    if (error) throw new Error(`Unable to load products: ${error.message}`);
    const page = (data ?? []) as ProductRecord[];
    products.push(...page);
    if (page.length < PAGE_SIZE) return products;
  }
}

async function fetchCategories(supabase: Awaited<ReturnType<typeof requireStoreAdmin>>) {
  const { data, error } = await supabase.from('categories').select('id, slug, name');
  if (error) throw new Error(`Unable to load categories: ${error.message}`);
  return (data ?? []) as CategoryRecord[];
}

async function fetchProductImages(supabase: Awaited<ReturnType<typeof requireStoreAdmin>>) {
  const images: ProductImageRecord[] = [];
  for (let start = 0; ; start += PAGE_SIZE) {
    const { data, error } = await supabase
      .from('product_images')
      .select('product_id, url')
      .order('position', { ascending: true })
      .range(start, start + PAGE_SIZE - 1);
    if (error) throw new Error(`Unable to load product images: ${error.message}`);
    const page = (data ?? []) as ProductImageRecord[];
    images.push(...page);
    if (page.length < PAGE_SIZE) return images;
  }
}

async function fetchProductVariants(supabase: Awaited<ReturnType<typeof requireStoreAdmin>>) {
  const variants: ProductVariantRecord[] = [];
  for (let start = 0; ; start += PAGE_SIZE) {
    const { data, error } = await supabase
      .from('product_variants')
      .select('id, product_id, name, sku, price, stock_quantity, attributes, is_active')
      .order('created_at', { ascending: true })
      .range(start, start + PAGE_SIZE - 1);
    if (error) throw new Error(`Unable to load product variants: ${error.message}`);
    const page = (data ?? []) as ProductVariantRecord[];
    variants.push(...page);
    if (page.length < PAGE_SIZE) return variants;
  }
}

async function fetchProductErpMeta(supabase: Awaited<ReturnType<typeof requireStoreAdmin>>) {
  const map = new Map<string, { hsn_code: string | null; gst_rate: number | null }>();
  for (let start = 0; ; start += PAGE_SIZE) {
    const { data, error } = await supabase
      .from('erp_product_inventory')
      .select('product_id, hsn_code, gst_rate')
      .range(start, start + PAGE_SIZE - 1);
    if (error) {
      if (isMissingRelationError(error)) return map;
      throw new Error(`Unable to load HSN codes and tax rates: ${error.message}`);
    }
    const page = (data ?? []) as Array<{
      product_id: string;
      hsn_code: string | null;
      gst_rate: number | string | null;
    }>;
    for (const row of page) {
      map.set(row.product_id, {
        hsn_code: row.hsn_code,
        gst_rate: row.gst_rate !== null && row.gst_rate !== undefined ? Number(row.gst_rate) : null,
      });
    }
    if (page.length < PAGE_SIZE) return map;
  }
}

function isMissingRelationError(error: { code?: string; message?: string }) {
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    /does not exist|schema cache/i.test(error.message ?? '')
  );
}

function workbookResponse(buffer: Buffer, filename: string) {
  return new Response(new Uint8Array(buffer), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length': String(buffer.byteLength),
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

function parseAttributes(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const entries = Object.entries(value);
  return Object.fromEntries(entries.filter((entry): entry is [string, string] => typeof entry[1] === 'string'));
}

function groupBy<T>(values: T[], keyOf: (value: T) => string) {
  const grouped = new Map<string, T[]>();
  for (const value of values) grouped.set(keyOf(value), [...(grouped.get(keyOf(value)) ?? []), value]);
  return grouped;
}

function handleRouteError(error: unknown) {
  const message = error instanceof Error ? error.message : 'Unexpected bulk product management error.';
  if (error instanceof ProductWorkbookValidationError) {
    return NextResponse.json({ error: message }, { status: 400 });
  }
  const status = /administrator|authorization|access/i.test(message) ? 403 : 500;
  return NextResponse.json({ error: message }, { status });
}
