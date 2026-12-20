'use client';

import { Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import { formatPrice } from '@/lib/utils';
import { useCatalog } from '@/lib/store/use-catalog';
import AddToCartMinimal from '@/components/storefront/AddToCartMinimal';

function ProductsContent() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const categorySlug = searchParams.get('category');
  const searchQuery = searchParams.get('search')?.trim() || null;
  const sortBy = searchParams.get('sort') || '';
  const featuredOnly = searchParams.get('featured') === 'true';
  const offersOnly = searchParams.get('offers') === 'true';
  const requestedPage = Number(searchParams.get('page') ?? 1);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const { products, categories, loading, error, total, pageCount } = useCatalog({
    page,
    pageSize: 24,
    categorySlug,
    search: searchQuery,
    sort: sortBy,
    featuredOnly,
    offersOnly,
  });

  const filteredProducts = products;
  const currentParams = new URLSearchParams(searchParams.toString());
  const updateFilterUrl = (key: string, value: string) => {
    const params = new URLSearchParams(currentParams);
    if (value) params.set(key, value);
    else params.delete(key);
    params.delete('page');
    const query = params.toString();
    return query ? `/products?${query}` : '/products';
  };
  const pageUrl = (targetPage: number) => {
    const params = new URLSearchParams(currentParams);
    if (targetPage <= 1) params.delete('page');
    else params.set('page', String(targetPage));
    return `/products?${params.toString()}`;
  };

  const currentCategory = categories.find((c) => c.slug === categorySlug);
  const listingTitle = featuredOnly
    ? 'Featured Products'
    : offersOnly
      ? 'Offers'
      : currentCategory?.name || 'All Products';

  if (loading) {
    return (
      <main className="max-w-6xl mx-auto px-4 py-8">
        <div className="h-8 bg-gray-200 rounded w-48 mb-6" />
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="animate-pulse">
              <div className="aspect-square bg-gray-200 rounded-lg mb-3" />
              <div className="h-4 bg-gray-200 rounded w-3/4 mb-2" />
              <div className="h-4 bg-gray-200 rounded w-1/4" />
            </div>
          ))}
        </div>
      </main>
    );
  }

  if (error) return <main className="max-w-6xl mx-auto px-4 py-8 text-center" role="alert">{error}</main>;

  return (
    <main className="max-w-6xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="mb-6">
        <nav className="text-sm text-gray-500 mb-2">
          <Link href="/" className="hover:text-gray-900">Home</Link>
          <span className="mx-2">/</span>
          <span className="text-gray-900">{listingTitle}</span>
        </nav>
        <h1 className="text-2xl font-semibold text-gray-900">
          {listingTitle}
        </h1>
        <form action="/products" className="mt-4 flex gap-2">
          <input
            type="search"
            name="search"
            defaultValue={searchQuery ?? ''}
            placeholder="Search products"
            aria-label="Search products"
            className="min-w-0 flex-1 rounded-lg border border-gray-200 px-3 py-2 text-sm"
          />
          {categorySlug && <input type="hidden" name="category" value={categorySlug} />}
          {sortBy && <input type="hidden" name="sort" value={sortBy} />}
          {featuredOnly && <input type="hidden" name="featured" value="true" />}
          {offersOnly && <input type="hidden" name="offers" value="true" />}
          <button type="submit" className="rounded-lg bg-black px-4 py-2 text-sm font-medium text-white">
            Search
          </button>
        </form>
      </div>

      <div className="flex gap-8">
        {/* Sidebar Filters */}
        <aside className="w-48 shrink-0 hidden md:block">
          {/* Categories */}
          <div className="mb-6">
            <h3 className="text-sm font-medium text-gray-900 mb-3">Categories</h3>
            <ul className="space-y-2">
              <li>
                <Link
                  href="/products"
                  className={`text-sm ${!categorySlug ? 'text-black font-medium' : 'text-gray-600 hover:text-gray-900'}`}
                >
                  All
                </Link>
              </li>
              {categories.map((cat) => (
                <li key={cat.id}>
                  <Link
                    href={updateFilterUrl('category', cat.slug)}
                    className={`text-sm ${categorySlug === cat.slug ? 'text-black font-medium' : 'text-gray-600 hover:text-gray-900'}`}
                  >
                    {cat.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Sort */}
          <div>
            <h3 className="text-sm font-medium text-gray-900 mb-3">Sort by</h3>
            <ul className="space-y-2">
              {[
                { value: '', label: 'Newest' },
                { value: 'price_asc', label: 'Price: Low to High' },
                { value: 'price_desc', label: 'Price: High to Low' },
                { value: 'name', label: 'Name' },
              ].map((opt) => (
                <li key={opt.value}>
                  <Link
                    href={updateFilterUrl('sort', opt.value)}
                    className={`text-sm ${(sortBy || '') === opt.value ? 'text-black font-medium' : 'text-gray-600 hover:text-gray-900'}`}
                  >
                    {opt.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </aside>

        {/* Products Grid */}
        <div className="flex-1">
          <div className="mb-4 grid grid-cols-2 gap-3 md:hidden">
            <label className="text-xs text-gray-600">
              Category
              <select
                value={categorySlug ?? ''}
                onChange={(event) => router.push(updateFilterUrl('category', event.target.value))}
                className="mt-1 w-full rounded border border-gray-200 bg-white px-2 py-2 text-sm"
                aria-label="Filter by category"
              >
                <option value="">All categories</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.slug}>{category.name}</option>
                ))}
              </select>
            </label>
            <label className="text-xs text-gray-600">
              Sort by
              <select
                value={sortBy}
                onChange={(event) => router.push(updateFilterUrl('sort', event.target.value))}
                className="mt-1 w-full rounded border border-gray-200 bg-white px-2 py-2 text-sm"
                aria-label="Sort products"
              >
                <option value="">Newest</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
                <option value="name">Name</option>
              </select>
            </label>
          </div>
          <p className="text-sm text-gray-500 mb-4">
            {total} product{total !== 1 ? 's' : ''} found
          </p>

          {filteredProducts.length === 0 ? (
            <div className="text-center py-12">
              <p className="text-gray-500">No products found</p>
              <Link href="/products" className="text-sm text-blue-600 hover:underline mt-2 inline-block">
                Clear filters
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredProducts.map((product) => (
                <article key={product.id} className="group">
                  <Link href={`/product/${product.slug}`} className="block">
                    <div className="relative aspect-square bg-gray-100 rounded-lg overflow-hidden mb-3">
                      {product.images?.[0] ? (
                        <Image
                          src={product.images[0].url}
                          alt={product.name}
                          fill
                          sizes="(min-width: 1024px) 33vw, 50vw"
                          unoptimized
                          className="object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-gray-300">
                          <svg className="w-12 h-12" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                          </svg>
                        </div>
                      )}
                    </div>
                  </Link>

                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <Link href={`/product/${product.slug}`}>
                        <h2 className="text-sm font-medium text-gray-900 truncate hover:text-gray-600">
                          {product.name}
                        </h2>
                      </Link>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-sm font-semibold text-gray-900">
                          {formatPrice(product.price)}
                        </span>
                        {product.compare_at_price && (
                          <span className="text-xs text-gray-400 line-through">
                            {formatPrice(product.compare_at_price)}
                          </span>
                        )}
                      </div>
                    </div>

                    <AddToCartMinimal product={product} />
                  </div>
                </article>
              ))}
            </div>
          )}
          {pageCount > 1 && (
            <nav aria-label="Product pages" className="mt-8 flex items-center justify-center gap-4">
              {page > 1 ? (
                <Link href={pageUrl(page - 1)} className="rounded border px-3 py-2 text-sm">
                  Previous
                </Link>
              ) : (
                <span className="rounded border px-3 py-2 text-sm text-gray-400">Previous</span>
              )}
              <span className="text-sm text-gray-600">Page {page} of {pageCount}</span>
              {page < pageCount ? (
                <Link href={pageUrl(page + 1)} className="rounded border px-3 py-2 text-sm">
                  Next
                </Link>
              ) : (
                <span className="rounded border px-3 py-2 text-sm text-gray-400">Next</span>
              )}
            </nav>
          )}
        </div>
      </div>
    </main>
  );
}

export default function ProductsPage() {
  return (
    <Suspense fallback={
      <main className="max-w-6xl mx-auto px-4 py-8">
        <div className="h-8 bg-gray-200 rounded w-48 mb-6 animate-pulse" />
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(6)].map((_, i) => (
            <div key={i} className="animate-pulse">
              <div className="aspect-square bg-gray-200 rounded-lg mb-3" />
              <div className="h-4 bg-gray-200 rounded w-3/4 mb-2" />
              <div className="h-4 bg-gray-200 rounded w-1/4" />
            </div>
          ))}
        </div>
      </main>
    }>
      <ProductsContent />
    </Suspense>
  );
}
