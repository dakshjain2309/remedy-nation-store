import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import BulkProductEditTable, {
  type AdminCategoryOption,
  type AdminProductRow,
} from '@/components/admin/BulkProductEditTable';

export const dynamic = 'force-dynamic';

type RawProduct = {
  id: string;
  name: string;
  slug: string;
  sku: string | null;
  description: string | null;
  price: number;
  compare_at_price: number | null;
  stock_quantity: number;
  is_active: boolean;
  is_featured: boolean;
  category_id: string | null;
};

type RawErpMeta = {
  product_id: string;
  hsn_code: string | null;
  gst_rate: number | string | null;
};

type RawVariant = {
  id: string;
  product_id: string;
  name: string;
  sku: string | null;
  price: number | string | null;
  stock_quantity: number;
  attributes: unknown;
  is_active: boolean;
};

type RawImage = {
  id: string;
  product_id: string;
  url: string;
  alt_text: string | null;
  position: number;
};

export default async function AdminProductsPage() {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect('/login?redirect=/admin/products');
  }

  const { data: isAdmin, error: adminError } = await supabase.rpc('is_store_admin');

  if (adminError || isAdmin !== true) {
    redirect('/account');
  }

  const [productsResult, categoriesResult, erpMetaResult, variantsResult, imagesResult] = await Promise.all([
    supabase
      .from('products')
      .select('id, name, slug, sku, description, price, compare_at_price, stock_quantity, is_active, is_featured, category_id')
      .order('created_at', { ascending: false }),
    supabase.from('categories').select('id, name').order('name', { ascending: true }),
    supabase.from('erp_product_inventory').select('product_id, hsn_code, gst_rate'),
    supabase
      .from('product_variants')
      .select('id, product_id, name, sku, price, stock_quantity, attributes, is_active')
      .order('created_at', { ascending: true }),
    supabase
      .from('product_images')
      .select('id, product_id, url, alt_text, position')
      .order('position', { ascending: true })
      .order('created_at', { ascending: true }),
  ]);

  const error = productsResult.error;
  const rawProducts = (productsResult.data ?? []) as RawProduct[];
  const categories = (categoriesResult.data ?? []) as AdminCategoryOption[];
  const erpMetaMap = new Map<string, { hsn_code: string | null; gst_rate: number | null }>();
  if (!erpMetaResult.error) {
    for (const row of (erpMetaResult.data ?? []) as RawErpMeta[]) {
      erpMetaMap.set(row.product_id, {
        hsn_code: row.hsn_code,
        gst_rate: row.gst_rate !== null && row.gst_rate !== undefined ? Number(row.gst_rate) : null,
      });
    }
  }

  const variantsByProduct = new Map<string, AdminProductRow['variants']>();
  if (!variantsResult.error) {
    for (const v of (variantsResult.data ?? []) as RawVariant[]) {
      const list = variantsByProduct.get(v.product_id) ?? [];
      list.push({
        id: v.id,
        product_id: v.product_id,
        name: v.name,
        sku: v.sku,
        price: v.price !== null && v.price !== undefined ? Number(v.price) : null,
        stock_quantity: Number(v.stock_quantity || 0),
        attributes:
          v.attributes && typeof v.attributes === 'object' && !Array.isArray(v.attributes)
            ? (v.attributes as Record<string, string>)
            : {},
        is_active: Boolean(v.is_active),
      });
      variantsByProduct.set(v.product_id, list);
    }
  }

  const imagesByProduct = new Map<string, NonNullable<AdminProductRow['images']>>();
  if (!imagesResult.error) {
    for (const img of (imagesResult.data ?? []) as RawImage[]) {
      const list = imagesByProduct.get(img.product_id) ?? [];
      list.push({
        id: img.id,
        product_id: img.product_id,
        url: img.url,
        alt_text: img.alt_text ?? null,
        position: Number(img.position ?? 0),
      });
      imagesByProduct.set(img.product_id, list);
    }
  }

  const products: AdminProductRow[] = rawProducts.map((p) => ({
    ...p,
    hsn_code: erpMetaMap.get(p.id)?.hsn_code ?? null,
    gst_rate: erpMetaMap.get(p.id)?.gst_rate ?? null,
    variants: variantsByProduct.get(p.id) ?? [],
    images: imagesByProduct.get(p.id) ?? [],
  }));

  const activeCount = products.filter((p) => p.is_active).length;
  const lowStockCount = products.filter((p) => p.stock_quantity <= 5).length;

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#e5e5e0] pb-6 dark:border-[#2a2f2c]">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#171916] dark:text-[#f1f2ee]">
            Products
          </h1>
          <p className="mt-1.5 text-[13px] text-[#5c615a] dark:text-[#9aa097]">
            <span className="font-mono-num">{products.length}</span> total
            <span aria-hidden="true" className="mx-2 text-[#c7c9c2] dark:text-[#444b46]">·</span>
            <span className="font-mono-num">{activeCount}</span> active
            <span aria-hidden="true" className="mx-2 text-[#c7c9c2] dark:text-[#444b46]">·</span>
            <span className="font-mono-num">{lowStockCount}</span> low stock
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/admin/products/bulk"
            className="inline-flex min-h-10 items-center rounded-lg border border-[#e5e5e0] bg-white px-4 py-2 text-[13px] font-medium text-[#171916] transition-colors hover:bg-[#efefeb] dark:border-[#2a2f2c] dark:bg-[#181b19] dark:text-[#f1f2ee] dark:hover:bg-[#212522] whitespace-nowrap shrink-0"
          >
            Bulk import / export
          </Link>
          <Link
            href="/admin/products/new"
            className="inline-flex min-h-10 items-center rounded-lg bg-[#1c4532] px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#153526] dark:bg-[#3d7a5c] dark:hover:bg-[#4a8d6c] whitespace-nowrap shrink-0"
          >
            Add product
          </Link>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="mt-6 rounded-xl border border-[#fecaca] bg-[#fef2f2] p-5 text-[14px] text-[#991b1b] dark:border-[#7f1d1d] dark:bg-[#2b1414] dark:text-[#fca5a5]"
        >
          Unable to load products: {error.message}
        </div>
      ) : products.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed border-[#c7c9c2] bg-white px-6 py-16 text-center dark:border-[#3c433e] dark:bg-[#181b19]">
          <h2 className="text-[16px] font-semibold text-[#171916] dark:text-[#f1f2ee]">
            No products yet
          </h2>
          <p className="mt-1.5 text-[14px] text-[#5c615a] dark:text-[#9aa097]">
            Add your first Remedy Nation product or import a catalog spreadsheet to get started.
          </p>
          <Link
            href="/admin/products/new"
            className="mt-5 inline-flex min-h-10 items-center rounded-lg bg-[#1c4532] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#153526] dark:bg-[#3d7a5c] dark:hover:bg-[#4a8d6c]"
          >
            Add first product
          </Link>
        </div>
      ) : (
        <BulkProductEditTable products={products} categories={categories} />
      )}
    </main>
  );
}
