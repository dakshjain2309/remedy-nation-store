export type CatalogSort = 'newest' | 'price_asc' | 'price_desc' | 'name';

export interface CatalogFilters {
  page: number;
  pageSize: number;
  categorySlug: string | null;
  search: string | null;
  sort: CatalogSort;
  featuredOnly: boolean;
  offersOnly: boolean;
}

export interface CatalogProductFields {
  is_active: boolean;
  is_featured: boolean;
  category_id: string | null;
  name: string;
  price: number;
  compare_at_price: number | null;
}

export function matchesCatalogProduct(
  product: CatalogProductFields,
  filters: CatalogFilters,
  categoryId: string | null
): boolean {
  return product.is_active &&
    (!filters.featuredOnly || product.is_featured) &&
    (!filters.categorySlug || product.category_id === categoryId) &&
    (!filters.search || product.name.toLocaleLowerCase().includes(filters.search.toLocaleLowerCase())) &&
    (!filters.offersOnly ||
      (product.compare_at_price !== null && product.compare_at_price > product.price));
}

export function parseCatalogFilters(params: URLSearchParams): CatalogFilters {
  const rawPage = Number(params.get('page') ?? 1);
  const rawPageSize = Number(params.get('pageSize') ?? 24);
  const rawSort = params.get('sort');
  const category = params.get('category')?.trim() ?? '';
  const search = params.get('search')?.trim().slice(0, 120) ?? '';

  return {
    page: Number.isSafeInteger(rawPage) && rawPage > 0 ? Math.min(rawPage, 100_000) : 1,
    pageSize: Number.isSafeInteger(rawPageSize) && rawPageSize > 0
      ? Math.min(rawPageSize, 48)
      : 24,
    categorySlug: /^[a-z0-9][a-z0-9-]{0,99}$/i.test(category) ? category : null,
    search: search ? search : null,
    sort: rawSort === 'price_asc' || rawSort === 'price_desc' || rawSort === 'name'
      ? rawSort
      : 'newest',
    featuredOnly: params.get('featured') === 'true',
    offersOnly: params.get('offers') === 'true',
  };
}
