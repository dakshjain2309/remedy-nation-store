import { createClient } from '@supabase/supabase-js';
import { mockProducts, mockCategories } from '@/lib/mock-data';
import { getLiveStoreOrigin } from '@/lib/live-store';
import type { Product, Category, ProductImage, ProductVariant } from '@/types';

const STRIPS_CATEGORY_ID = 'rn-category-strips';

export function ensureStripsCategory(products: Product[], categories: Category[]) {
  const existingStrips = categories.find(
    (category) =>
      category.slug.toLowerCase() === 'strips' ||
      category.name.trim().toLowerCase() === 'strips'
  );

  const stripsCategory: Category = existingStrips ?? {
    id: STRIPS_CATEGORY_ID,
    name: 'Strips',
    slug: 'strips',
    description: 'Copper, brass, iron, steel, and aluminium Vastu correction strips.',
    parent_id: null,
    image_url: null,
    is_active: true,
    created_at: '2026-12-30T00:00:00.000Z',
  };

  const nextCategories = existingStrips ? categories : [...categories, stripsCategory];
  const nextProducts = products.map((product) => {
    if (!product.category_id && /\bstrip\b/i.test(product.name)) {
      return {
        ...product,
        category_id: stripsCategory.id,
        category: stripsCategory,
      };
    }
    return product;
  });

  return { products: nextProducts, categories: nextCategories };
}

export async function loadCatalogServer(): Promise<{
  products: Product[];
  categories: Category[];
}> {
  const url = String(process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
  const key = String(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();

  if (
    url.startsWith('https://') &&
    url.includes('.supabase.co') &&
    key &&
    !key.includes('placeholder')
  ) {
    try {
      const supabase = createClient(url, key, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const [productResult, categoryResult, imageResult, variantResult] = await Promise.all([
        supabase.from('products').select('*').eq('is_active', true),
        supabase.from('categories').select('*').eq('is_active', true),
        supabase.from('product_images').select('*'),
        supabase.from('product_variants').select('*').eq('is_active', true),
      ]);
      for (const result of [productResult, categoryResult, imageResult, variantResult]) {
        if (result.error) throw result.error;
      }
      const categories = (categoryResult.data || []) as Category[];
      const categoryMap = new Map(categories.map((category) => [category.id, category]));
      const images = (imageResult.data || []) as ProductImage[];
      const variants = (variantResult.data || []) as ProductVariant[];
      const products = ((productResult.data || []) as Product[]).map((product) => ({
        ...product,
        digital_file_url: null,
        category: product.category_id ? categoryMap.get(product.category_id) : undefined,
        images: images
          .filter((image) => image.product_id === product.id)
          .sort((a, b) => a.position - b.position),
        variants: variants.filter((variant) => variant.product_id === product.id),
      }));
      return ensureStripsCategory(products, categories);
    } catch (error) {
      console.warn('Server catalog Supabase query failed, trying fallback:', error);
    }
  }

  const liveOrigin = getLiveStoreOrigin();
  if (liveOrigin) {
    try {
      const upstream = await fetch(`${liveOrigin}/api/catalog`, {
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      });
      if (upstream.ok) {
        const payload = await upstream.json();
        if (payload && Array.isArray(payload.products) && Array.isArray(payload.categories)) {
          return ensureStripsCategory(
            payload.products as Product[],
            payload.categories as Category[]
          );
        }
      }
    } catch (error) {
      console.warn('Server catalog live proxy unavailable:', error);
    }
  }

  return ensureStripsCategory(mockProducts, mockCategories);
}
