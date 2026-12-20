import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { CartItem, Product, ProductVariant } from '@/types';
import { canAddCartQuantity, clampCartQuantity } from '@/lib/checkout/cart-policy';

interface CartState {
  items: CartItem[];
  addItem: (product: Product, variant?: ProductVariant, quantity?: number) => boolean;
  removeItem: (itemId: string) => void;
  updateQuantity: (itemId: string, quantity: number) => void;
  clearCart: () => void;
  getSubtotal: () => number;
  getItemCount: () => number;
}

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],

      addItem: (product: Product, variant?: ProductVariant, quantity: number = 1) => {
        const availableStock = variant?.stock_quantity ?? product.stock_quantity;
        if (!product.is_active || (variant && (!variant.is_active || variant.product_id !== product.id)) ||
            !canAddCartQuantity(0, quantity, availableStock)) {
          return false;
        }

        let accepted = false;
        set((state) => {
          const existingItemIndex = state.items.findIndex(
            (item) =>
              item.product.id === product.id &&
              item.variant?.id === variant?.id
          );

          if (existingItemIndex > -1) {
            const nextQuantity = state.items[existingItemIndex].quantity + quantity;
            if (!canAddCartQuantity(state.items[existingItemIndex].quantity, quantity, availableStock)) {
              return state;
            }
            const newItems = [...state.items];
            newItems[existingItemIndex] = { ...newItems[existingItemIndex], quantity: nextQuantity };
            accepted = true;
            return { items: newItems };
          }

          const newItem: CartItem = {
            id: variant ? `${product.id}-${variant.id}` : product.id,
            product,
            variant,
            quantity,
          };

          accepted = true;
          return { items: [...state.items, newItem] };
        });
        return accepted;
      },

      removeItem: (itemId: string) => {
        set((state) => ({
          items: state.items.filter((item) => item.id !== itemId),
        }));
      },

      updateQuantity: (itemId: string, quantity: number) => {
        if (!Number.isInteger(quantity)) return;
        if (quantity < 1) {
          get().removeItem(itemId);
          return;
        }

        const item = get().items.find((entry) => entry.id === itemId);
        if (!item || !Number.isFinite(quantity)) return;
        const availableStock = item.variant?.stock_quantity ?? item.product.stock_quantity;
        const maxQuantity = clampCartQuantity(availableStock, availableStock);
        if (maxQuantity < 1) {
          get().removeItem(itemId);
          return;
        }
        set((state) => ({
          items: state.items.map((entry) => entry.id === itemId
            ? { ...entry, quantity: clampCartQuantity(quantity, maxQuantity) }
            : entry),
        }));
      },

      clearCart: () => {
        set({ items: [] });
      },

      getSubtotal: () => {
        return get().items.reduce((total, item) => {
          const price = item.variant?.price ?? item.product.price;
          return total + price * item.quantity;
        }, 0);
      },

      getItemCount: () => {
        return get().items.reduce((count, item) => count + item.quantity, 0);
      },
    }),
    {
      name: 'cart-storage',
    }
  )
);
