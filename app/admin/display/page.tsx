import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import {
  EMPTY_STOREFRONT_DISPLAY,
  STOREFRONT_DISPLAY_SETTINGS_KEY,
  applyStorefrontDisplayToCategories,
  parseStorefrontDisplayConfig,
} from '@/lib/storefront-display';
import StorefrontDisplayManager, {
  type DisplayAdminCategory,
  type DisplayAdminProduct,
} from '@/components/admin/StorefrontDisplayManager';
import type { Category } from '@/types';

export const dynamic = 'force-dynamic';

const STRIPS_CATEGORY_ID = 'rn-category-strips';

export default async function AdminDisplayPage() {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect('/login?redirect=/admin/display');
  }

  const { data: isAdmin, error: adminError } = await supabase.rpc('is_store_admin');
  if (adminError || isAdmin !== true) {
    redirect('/account');
  }

  const [productsResult, categoriesResult, imagesResult, displayResult] = await Promise.all([
    supabase
      .from('products')
      .select('id, name, slug, sku, price, compare_at_price, stock_quantity, is_active, is_featured, category_id')
      .order('name', { ascending: true }),
    supabase
      .from('categories')
      .select('id, name, slug, description, parent_id, image_url, is_active, created_at')
      .eq('is_active', true)
      .order('name', { ascending: true }),
    supabase
      .from('product_images')
      .select('product_id, url, position')
      .order('position', { ascending: true }),
    supabase
      .from('store_settings')
      .select('value')
      .eq('key', STOREFRONT_DISPLAY_SETTINGS_KEY)
      .maybeSingle(),
  ]);

  const display = !displayResult.error
    ? parseStorefrontDisplayConfig(displayResult.data?.value)
    : EMPTY_STOREFRONT_DISPLAY;

  const rawCategories = (categoriesResult.data ?? []) as Category[];
  const hasStrips = rawCategories.some(
    (c) => c.slug.toLowerCase() === 'strips' || c.name.trim().toLowerCase() === 'strips'
  );
  const withStrips: Category[] = hasStrips
    ? rawCategories
    : [
        ...rawCategories,
        {
          id: STRIPS_CATEGORY_ID,
          name: 'Strips',
          slug: 'strips',
          description: 'Copper, brass, iron, steel, and aluminium Vastu correction strips.',
          parent_id: null,
          image_url: null,
          is_active: true,
          created_at: '2026-12-30T00:00:00.000Z',
        },
      ];

  const orderedCategories = applyStorefrontDisplayToCategories(withStrips, display);
  const stripsCategory = orderedCategories.find((c) => c.slug.toLowerCase() === 'strips');
  const categoryNameById = new Map(orderedCategories.map((c) => [c.id, c.name]));

  const firstImageByProduct = new Map<string, string>();
  for (const img of (imagesResult.data ?? []) as Array<{ product_id: string; url: string }>) {
    if (!firstImageByProduct.has(img.product_id) && img.url) {
      firstImageByProduct.set(img.product_id, img.url);
    }
  }

  const productCountByCategory = new Map<string, number>();
  const products: DisplayAdminProduct[] = ((productsResult.data ?? []) as Array<{
    id: string;
    name: string;
    slug: string;
    sku: string | null;
    price: number | string;
    compare_at_price: number | string | null;
    stock_quantity: number;
    is_active: boolean;
    is_featured: boolean;
    category_id: string | null;
  }>).map((p) => {
    const effectiveCategoryId =
      !p.category_id && /\bstrip\b/i.test(p.name) && stripsCategory
        ? stripsCategory.id
        : p.category_id;
    if (p.is_active && effectiveCategoryId) {
      productCountByCategory.set(
        effectiveCategoryId,
        (productCountByCategory.get(effectiveCategoryId) ?? 0) + 1
      );
    }
    return {
      id: p.id,
      name: p.name,
      slug: p.slug,
      sku: p.sku,
      price: Number(p.price ?? 0),
      compare_at_price:
        p.compare_at_price !== null && p.compare_at_price !== undefined
          ? Number(p.compare_at_price)
          : null,
      stock_quantity: Number(p.stock_quantity ?? 0),
      is_active: Boolean(p.is_active),
      is_featured: Boolean(p.is_featured),
      category_name: effectiveCategoryId ? categoryNameById.get(effectiveCategoryId) ?? null : null,
      image_url: firstImageByProduct.get(p.id) ?? null,
    };
  });

  const categories: DisplayAdminCategory[] = orderedCategories.map((c) => ({
    id: c.id,
    name: c.name,
    slug: c.slug,
    image_url: c.image_url,
    product_count: productCountByCategory.get(c.id) ?? 0,
  }));

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="border-b border-[#e5e5e0] pb-6 dark:border-[#2a2f2c]">
        <h1 className="text-2xl font-semibold tracking-tight text-[#171916] dark:text-[#f1f2ee]">
          Featured, Offers &amp; Categories
        </h1>
        <p className="mt-1.5 text-[13px] text-[#5c615a] dark:text-[#9aa097]">
          Control which products appear as Featured, which products appear in Offers, and the image and display order for each category across your storefront.
        </p>
      </div>

      {productsResult.error ? (
        <div
          role="alert"
          className="mt-6 rounded-xl border border-[#fecaca] bg-[#fef2f2] p-5 text-[14px] text-[#991b1b]"
        >
          Unable to load products: {productsResult.error.message}
        </div>
      ) : (
        <StorefrontDisplayManager
          products={products}
          categories={categories}
          initialDisplay={display}
          settingsError={displayResult.error?.message ?? null}
        />
      )}
    </main>
  );
}
