'use client';

import { useEffect, useMemo, useState } from 'react';
import type { Product, Category } from '@/types';
import {
  mergeCatalogProducts,
  useLocalCatalogOverridesStore,
} from '@/lib/store/local-catalog-overrides';

export function useCatalog() {
  const [baseProducts, setBaseProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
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
        setBaseProducts(data.products || []);
        setCategories(data.categories || []);
      })
      .catch((err) => {
        if (err.name !== 'AbortError') setError('Products could not be loaded. Please try again later.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  const products = useMemo(() => {
    if (!mounted) return baseProducts;
    return mergeCatalogProducts(baseProducts, createdProducts, updatedProducts);
  }, [baseProducts, createdProducts, updatedProducts, mounted]);

  return { products, baseProducts, categories, loading, error };
}
