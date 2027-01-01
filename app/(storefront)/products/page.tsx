import { Suspense } from 'react';
import { loadCatalogServer } from '@/lib/catalog-server';
import ProductsClient from '@/components/storefront/ProductsClient';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

function firstParam(value: string | string[] | undefined): string | null {
  if (typeof value === 'string') return value;
  if (Array.isArray(value) && value.length > 0) return value[0] ?? null;
  return null;
}

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [params, { products, categories, display }] = await Promise.all([
    searchParams,
    loadCatalogServer(),
  ]);

  const initialCategory = firstParam(params.category);
  const initialSearch = firstParam(params.search);
  const initialSort = firstParam(params.sort);
  const initialFeatured = firstParam(params.featured) === 'true';
  const initialOffers = firstParam(params.offers) === 'true';

  return (
    <Suspense
      fallback={
        <main className="max-w-6xl mx-auto px-4 py-8">
          <h1 className="text-2xl font-semibold text-gray-900 mb-6">All Products</h1>
        </main>
      }
    >
      <ProductsClient
        initialProducts={products}
        initialCategories={categories}
        initialDisplay={display}
        initialCategory={initialCategory}
        initialSearch={initialSearch}
        initialSort={initialSort}
        initialFeatured={initialFeatured}
        initialOffers={initialOffers}
      />
    </Suspense>
  );
}
