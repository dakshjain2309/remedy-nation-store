'use client';

import { useEffect, useState } from 'react';
import type { Product, Category } from '@/types';

interface CatalogOptions {
  categoriesOnly?: boolean;
  page?: number;
  pageSize?: number;
  categorySlug?: string | null;
  search?: string | null;
  sort?: string | null;
  featuredOnly?: boolean;
  offersOnly?: boolean;
}

export function useCatalog({
  categoriesOnly = false,
  page,
  pageSize,
  categorySlug,
  search,
  sort,
  featuredOnly,
  offersOnly,
}: CatalogOptions = {}) {
  const [result, setResult] = useState<{
    url: string | null;
    products: Product[];
    categories: Category[];
    total: number;
    pageCount: number;
    error: string | null;
  }>({
    url: null,
    products: [],
    categories: [],
    total: 0,
    pageCount: 0,
    error: null,
  });

  const params = new URLSearchParams();
  if (categoriesOnly) params.set('categoriesOnly', 'true');
  if (page !== undefined) params.set('page', String(page));
  if (pageSize !== undefined) params.set('pageSize', String(pageSize));
  if (categorySlug) params.set('category', categorySlug);
  if (search) params.set('search', search);
  if (sort) params.set('sort', sort);
  if (featuredOnly) params.set('featured', 'true');
  if (offersOnly) params.set('offers', 'true');
  const requestUrl = `/api/catalog${params.size ? `?${params.toString()}` : ''}`;

  useEffect(() => {
    const controller = new AbortController();
    fetch(
      requestUrl,
      { signal: controller.signal, cache: 'no-store' }
    )
      .then(async response => {
        if (!response.ok) throw new Error(`Catalog request failed (${response.status})`);
        return response.json();
      })
      .then(data => {
        setResult({
          url: requestUrl,
          products: data.products || [],
          categories: data.categories || [],
          total: data.total ?? (data.products || []).length,
          pageCount: data.pageCount ?? 1,
          error: null,
        });
      })
      .catch(err => {
        if (err.name !== 'AbortError') {
          setResult({
            url: requestUrl,
            products: [],
            categories: [],
            total: 0,
            pageCount: 0,
            error: 'Products could not be loaded. Please try again later.',
          });
        }
      })
      ;
    return () => controller.abort();
  }, [requestUrl]);

  const isCurrentResult = result.url === requestUrl;
  return {
    products: isCurrentResult ? result.products : [],
    categories: isCurrentResult ? result.categories : [],
    loading: !isCurrentResult,
    error: isCurrentResult ? result.error : null,
    total: isCurrentResult ? result.total : 0,
    pageCount: isCurrentResult ? result.pageCount : 0,
  };
}
