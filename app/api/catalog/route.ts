import { NextResponse } from 'next/server';
import { getCloudflareContext } from '@opennextjs/cloudflare';
import { createClient } from '@supabase/supabase-js';
import type { Product, Category, ProductImage, ProductVariant } from '@/types';
import { isAllowedSupabaseUrl } from '@/lib/supabase/url';
import { matchesCatalogProduct, parseCatalogFilters } from '@/lib/storefront/catalog-filters';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET(request: Request) {
  try {
    // Worker runtime bindings: avoids relying on NEXT_PUBLIC_* build-time inlining.
    let bindings: Record<string, unknown> = {};
    try {
      const context = await getCloudflareContext({ async: true });
      bindings = context.env as unknown as Record<string, unknown>;
    } catch {
      // Local `next dev` does not necessarily have a Cloudflare context.
    }
    const url = String(bindings.NEXT_PUBLIC_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
    const key = String(bindings.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();
    if (!isAllowedSupabaseUrl(url) || !key || key.includes('placeholder')) {
      return NextResponse.json({ error: 'Supabase runtime variables are missing or invalid' }, { status: 503 });
    }

    // Only public/publishable credentials. RLS must also protect the database.
    const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    if (new URL(request.url).searchParams.get('categoriesOnly') === 'true') {
      const { data, error } = await supabase.from('categories').select('*').eq('is_active', true);
      if (error) throw error;
      return NextResponse.json(
        { categories: data || [] },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const params = new URL(request.url).searchParams;
    const filters = parseCatalogFilters(params);
    const isPagedRequest = ['page', 'pageSize', 'category', 'search', 'sort', 'featured', 'offers']
      .some((key) => params.has(key));
    const pageSize = isPagedRequest ? filters.pageSize : 1000;
    const [categoryResult] = await Promise.all([
      supabase.from('categories').select('*').eq('is_active', true).order('name'),
    ]);
    if (categoryResult.error) throw categoryResult.error;
    const categories = (categoryResult.data || []) as Category[];
    const categoryMap = new Map(categories.map(category => [category.id, category]));
    const selectedCategory = filters.categorySlug
      ? categories.find((category) => category.slug === filters.categorySlug)
      : undefined;
    const hasMissingCategory = Boolean(filters.categorySlug && !selectedCategory);
    let products: Product[] = [];
    let total = 0;

    if (filters.offersOnly) {
      const candidates: Product[] = [];
      for (let from = 0; ; from += 1000) {
        let query = supabase.from('products')
          .select('*')
          .eq('is_active', true)
          .not('compare_at_price', 'is', null)
          .order(
            filters.sort === 'price_asc' ? 'price' : filters.sort === 'price_desc' ? 'price' :
              filters.sort === 'name' ? 'name' : 'created_at',
            { ascending: filters.sort === 'price_asc' || filters.sort === 'name' }
          )
          .order('id', { ascending: true })
          .range(from, from + 999);
        if (hasMissingCategory) break;
        if (selectedCategory) query = query.eq('category_id', selectedCategory.id);
        if (filters.featuredOnly) query = query.eq('is_featured', true);
        if (filters.search) {
          const escapedSearch = filters.search.replace(/[\\%_]/g, '\\$&');
          query = query.ilike('name', `%${escapedSearch}%`);
        }
        const { data, error } = await query;
        if (error) throw error;
        const batch = (data || []) as Product[];
        candidates.push(...batch);
        if (batch.length < 1000) break;
      }
      const offers = candidates.filter((product) =>
        matchesCatalogProduct(product, filters, selectedCategory?.id ?? null)
      );
      total = offers.length;
      const offset = (filters.page - 1) * pageSize;
      products = isPagedRequest ? offers.slice(offset, offset + pageSize) : offers;
    } else if (!hasMissingCategory) {
      let query = supabase.from('products').select('*', { count: 'exact' }).eq('is_active', true);
      if (selectedCategory) query = query.eq('category_id', selectedCategory.id);
      if (filters.featuredOnly) query = query.eq('is_featured', true);
      if (filters.search) {
        const escapedSearch = filters.search.replace(/[\\%_]/g, '\\$&');
        query = query.ilike('name', `%${escapedSearch}%`);
      }
      const orderColumn = filters.sort === 'price_asc' || filters.sort === 'price_desc'
        ? 'price'
        : filters.sort === 'name'
          ? 'name'
          : 'created_at';
      query = query.order(orderColumn, {
        ascending: filters.sort === 'price_asc' || filters.sort === 'name',
      });
      query = query.order('id', { ascending: true });
      if (isPagedRequest) {
        const offset = (filters.page - 1) * pageSize;
        query = query.range(offset, offset + pageSize - 1);
      }
      const { data, error, count } = await query;
      if (error) throw error;
      products = (data || []) as Product[];
      total = count ?? products.length;
    }

    const images: ProductImage[] = [];
    const productIds = products.map(product => product.id);
    for (let index = 0; index < productIds.length; index += 20) {
      const { data, error } = await supabase
        .from('product_images')
        .select('*')
        .in('product_id', productIds.slice(index, index + 20))
        .order('position', { ascending: true })
        .order('created_at', { ascending: true })
        .order('id', { ascending: true });
      if (error) throw error;
      images.push(...((data || []) as ProductImage[]));
    }
    const variants: ProductVariant[] = [];
    for (let index = 0; index < productIds.length; index += 100) {
      const { data, error } = await supabase.from('product_variants')
        .select('*')
        .eq('is_active', true)
        .in('product_id', productIds.slice(index, index + 100));
      if (error) throw error;
      variants.push(...((data || []) as ProductVariant[]));
    }
    const imagesByProduct = new Map<string, ProductImage[]>();
    for (const image of images) {
      const productImages = imagesByProduct.get(image.product_id) || [];
      productImages.push(image);
      imagesByProduct.set(image.product_id, productImages);
    }
    const catalogProducts = products.map(product => ({
      ...product,
      // Never return private digital download URLs in the public catalog.
      digital_file_url: null,
      category: product.category_id ? categoryMap.get(product.category_id) : undefined,
      images: imagesByProduct.get(product.id) || [],
      variants: variants.filter(variant => variant.product_id === product.id),
    }));
    return NextResponse.json({
      products: catalogProducts,
      categories,
      total,
      page: filters.page,
      pageSize,
      pageCount: Math.ceil(total / pageSize),
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('Catalog retrieval failed:', error);
    return NextResponse.json({ error: 'Unable to load the product catalog' }, { status: 500 });
  }
}
