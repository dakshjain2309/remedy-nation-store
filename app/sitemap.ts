import type { MetadataRoute } from 'next';
import { createClient } from '@supabase/supabase-js';
import { getLiveStoreOrigin } from '@/lib/live-store';
import { getSiteUrl } from '@/lib/seo';

export const dynamic = 'force-dynamic';

type SitemapProductRow = {
  slug?: string | null;
  updated_at?: string | null;
  created_at?: string | null;
  is_active?: boolean | null;
  category_id?: string | null;
  name?: string | null;
};

type SitemapCategoryRow = {
  slug?: string | null;
  created_at?: string | null;
  is_active?: boolean | null;
};

const STATIC_ROUTES: Array<{
  path: string;
  changeFrequency: MetadataRoute.Sitemap[number]['changeFrequency'];
  priority: number;
}> = [
  { path: '/', changeFrequency: 'weekly', priority: 1.0 },
  { path: '/products', changeFrequency: 'daily', priority: 0.9 },
  { path: '/about', changeFrequency: 'monthly', priority: 0.7 },
  { path: '/contact', changeFrequency: 'monthly', priority: 0.7 },
  { path: '/faqs', changeFrequency: 'monthly', priority: 0.6 },
  { path: '/shipping-information', changeFrequency: 'monthly', priority: 0.5 },
  { path: '/returns-refunds', changeFrequency: 'monthly', priority: 0.5 },
  { path: '/privacy-policy', changeFrequency: 'yearly', priority: 0.3 },
  { path: '/terms-conditions', changeFrequency: 'yearly', priority: 0.3 },
];

function parseDate(value?: string | null): Date | undefined {
  if (!value) return undefined;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

async function fetchCatalogForSitemap(): Promise<{
  products: SitemapProductRow[];
  categories: SitemapCategoryRow[];
}> {
  const supabaseUrl = String(process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
  const supabaseAnonKey = String(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();

  if (
    supabaseUrl.startsWith('https://') &&
    supabaseUrl.includes('.supabase.co') &&
    supabaseAnonKey &&
    !supabaseAnonKey.includes('placeholder')
  ) {
    try {
      const supabase = createClient(supabaseUrl, supabaseAnonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const [productsResult, categoriesResult] = await Promise.all([
        supabase
          .from('products')
          .select('slug, updated_at, created_at, is_active, category_id, name')
          .eq('is_active', true),
        supabase
          .from('categories')
          .select('slug, created_at, is_active')
          .eq('is_active', true),
      ]);

      if (!productsResult.error && !categoriesResult.error) {
        return {
          products: (productsResult.data || []) as SitemapProductRow[],
          categories: (categoriesResult.data || []) as SitemapCategoryRow[],
        };
      }
    } catch (error) {
      console.warn('Sitemap Supabase query failed, trying live catalog fallback:', error);
    }
  }

  const liveOrigin = getLiveStoreOrigin();
  if (liveOrigin) {
    try {
      const response = await fetch(`${liveOrigin}/api/catalog`, {
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      });
      if (response.ok) {
        const payload = await response.json();
        return {
          products: Array.isArray(payload?.products) ? (payload.products as SitemapProductRow[]) : [],
          categories: Array.isArray(payload?.categories) ? (payload.categories as SitemapCategoryRow[]) : [],
        };
      }
    } catch (error) {
      console.warn('Sitemap live catalog fallback failed:', error);
    }
  }

  return { products: [], categories: [] };
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();
  const now = new Date();

  const entries: MetadataRoute.Sitemap = STATIC_ROUTES.map((route) => ({
    url: `${siteUrl}${route.path === '/' ? '' : route.path}`,
    lastModified: now,
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }));

  const { products, categories } = await fetchCatalogForSitemap();
  const seenCategorySlugs = new Set<string>();

  for (const category of categories) {
    if (category.is_active === false) continue;
    const slug = String(category.slug || '').trim();
    if (!slug || seenCategorySlugs.has(slug.toLowerCase())) continue;
    seenCategorySlugs.add(slug.toLowerCase());
    entries.push({
      url: `${siteUrl}/products?category=${encodeURIComponent(slug)}`,
      lastModified: parseDate(category.created_at) ?? now,
      changeFrequency: 'weekly',
      priority: 0.8,
    });
  }

  const hasUnlinkedStrip = products.some(
    (product) =>
      product.is_active !== false &&
      !product.category_id &&
      typeof product.name === 'string' &&
      /\bstrip\b/i.test(product.name)
  );
  if (hasUnlinkedStrip && !seenCategorySlugs.has('strips')) {
    entries.push({
      url: `${siteUrl}/products?category=strips`,
      lastModified: now,
      changeFrequency: 'weekly',
      priority: 0.8,
    });
  }

  const seenProductSlugs = new Set<string>();
  for (const product of products) {
    if (product.is_active === false) continue;
    const slug = String(product.slug || '').trim();
    if (!slug || seenProductSlugs.has(slug)) continue;
    seenProductSlugs.add(slug);
    entries.push({
      url: `${siteUrl}/product/${encodeURIComponent(slug)}`,
      lastModified: parseDate(product.updated_at) ?? parseDate(product.created_at) ?? now,
      changeFrequency: 'weekly',
      priority: 0.8,
    });
  }

  return entries;
}
