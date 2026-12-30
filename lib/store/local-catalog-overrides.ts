'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Product } from '@/types';

export type LocalProductPatch = Partial<
  Pick<
    Product,
    | 'name'
    | 'sku'
    | 'slug'
    | 'description'
    | 'price'
    | 'compare_at_price'
    | 'stock_quantity'
    | 'type'
    | 'is_active'
    | 'is_featured'
  >
>;

interface LocalCatalogOverridesState {
  createdProducts: Product[];
  updatedProducts: Record<string, LocalProductPatch>;
  upsertMany: (creates: Product[], updates: Record<string, LocalProductPatch>) => void;
  updateOne: (id: string, patch: LocalProductPatch) => void;
  resetOverrides: () => void;
}

export const useLocalCatalogOverridesStore = create<LocalCatalogOverridesState>()(
  persist(
    (set) => ({
      createdProducts: [],
      updatedProducts: {},

      upsertMany: (creates, updates) =>
        set((state) => {
          const existingCreatedMap = new Map(state.createdProducts.map((p) => [p.id, p]));
          const nextUpdated = { ...state.updatedProducts };

          for (const item of creates) {
            existingCreatedMap.set(item.id, item);
          }
          for (const [id, patch] of Object.entries(updates)) {
            if (existingCreatedMap.has(id)) {
              const prev = existingCreatedMap.get(id)!;
              existingCreatedMap.set(id, { ...prev, ...patch, updated_at: new Date().toISOString() });
            } else {
              nextUpdated[id] = { ...(nextUpdated[id] ?? {}), ...patch };
            }
          }

          return {
            createdProducts: Array.from(existingCreatedMap.values()),
            updatedProducts: nextUpdated,
          };
        }),

      updateOne: (id, patch) =>
        set((state) => {
          const isCreated = state.createdProducts.some((p) => p.id === id);
          if (isCreated) {
            return {
              createdProducts: state.createdProducts.map((p) =>
                p.id === id ? { ...p, ...patch, updated_at: new Date().toISOString() } : p
              ),
            };
          }
          return {
            updatedProducts: {
              ...state.updatedProducts,
              [id]: { ...(state.updatedProducts[id] ?? {}), ...patch },
            },
          };
        }),

      resetOverrides: () => set({ createdProducts: [], updatedProducts: {} }),
    }),
    {
      name: 'rn-local-catalog-overrides-v1',
    }
  )
);

export function mergeCatalogProducts(
  baseProducts: Product[],
  createdProducts: Product[],
  updatedProducts: Record<string, LocalProductPatch>
): Product[] {
  const mergedBase = baseProducts.map((product) => {
    const patch = updatedProducts[product.id];
    return patch ? { ...product, ...patch } : product;
  });
  const baseIds = new Set(mergedBase.map((p) => p.id));
  const extraCreated = createdProducts.filter((p) => !baseIds.has(p.id));
  return [...extraCreated, ...mergedBase];
}
