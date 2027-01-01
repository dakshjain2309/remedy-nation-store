'use client';

import { useEffect, useMemo, useState } from 'react';
import type { Product, Category } from '@/types';
import {
  mergeCatalogProducts,
  useLocalCatalogOverridesStore,
} from '@/lib/store/local-catalog-overrides';

import {
  EMPTY_STOREFRONT_DISPLAY,
  parseStorefrontDisplayConfig,
  type StorefrontDisplayConfig,
} from '@/lib/storefront-display';

export interface CatalogInitialData {
  products: Product[];
  categories: Category[];
  display?: StorefrontDisplayConfig;
}

export function useCatalog(initialData?: CatalogInitialData) {
  const hasInitialData = Boolean(
    initialData && (initialData.products.length > 0 || initialData.categories.length > 0)
  );
  const [baseProducts, setBaseProducts] = useState<Product[]>(initialData?.products ?? []);
  const [categories, setCategories] = useState<Category[]>(initialData?.categories ?? []);
  const [display, setDisplay] = useState<StorefrontDisplayConfig>(
    initialData?.display ?? EMPTY_STOREFRONT_DISPLAY
  );
  const [loading, setLoading] = useState(!hasInitialData);
  const [error, setError] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);

  const createdProducts = useLocalCatalogOverridesStore((state) => state.createdProducts);
  const updatedProducts = useLocalCatalogOverridesStore((state) => state.updatedProducts);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => setMounted(true));
    return () => window.cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/catalog', { signal: controller.signal, cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Catalog request failed (${response.status})`);
        return response.json();
      })
      .then((data) => {
        if (Array.isArray(data.products)) setBaseProducts(data.products);
        if (Array.isArray(data.categories)) setCategories(data.categories);
        if (data.display) setDisplay(parseStorefrontDisplayConfig(data.display));
        setError(null);
      })
      .catch((err) => {
        if (err.name !== 'AbortError' && !hasInitialData) {
          setError('Products could not be loaded. Please try again later.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [hasInitialData]);

  const products = useMemo(() => {
    if (!mounted) return baseProducts;
    return mergeCatalogProducts(baseProducts, createdProducts, updatedProducts);
  }, [baseProducts, createdProducts, updatedProducts, mounted]);

  return { products, baseProducts, categories, display, loading, error };
}
