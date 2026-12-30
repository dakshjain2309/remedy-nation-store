'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useCartStore } from '@/lib/store/cart';
import { formatPrice } from '@/lib/utils';
import type { Product, ProductVariant } from '@/types';

interface Props {
  product: Product;
  variants: ProductVariant[];
  onVariantChange?: (variant: ProductVariant | null) => void;
}

export default function ProductVariantSelectorMinimal({
  product,
  variants,
  onVariantChange,
}: Props) {
  const router = useRouter();
  const activeVariants = variants.filter((v) => v.is_active);
  const hasVariants = activeVariants.length > 0;

  const [selectedVariant, setSelectedVariant] = useState<ProductVariant | null>(
    hasVariants ? activeVariants[0] : null
  );
  const [quantity, setQuantity] = useState(1);
  const [added, setAdded] = useState(false);
  const addItem = useCartStore((state) => state.addItem);

  const currentStock = selectedVariant?.stock_quantity ?? product.stock_quantity;
  const currentPrice = selectedVariant?.price ?? product.price;
  const isOutOfStock = currentStock === 0;

  const selectVariant = (variant: ProductVariant) => {
    setSelectedVariant(variant);
    setQuantity((prev) => Math.max(1, Math.min(prev, variant.stock_quantity || 1)));
    onVariantChange?.(variant);
  };

  const handleAddToCart = () => {
    if (isOutOfStock) return;
    addItem(product, selectedVariant || undefined, quantity);
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1500);
  };

  const handleBuyNow = () => {
    if (isOutOfStock) return;
    addItem(product, selectedVariant || undefined, quantity);
    // Guests can browse & fill cart freely; checkout enforces login cleanly.
    router.push('/checkout');
  };

  return (
    <div className="space-y-5">
      {/* Variant Selector */}
      {hasVariants && (
        <div>
          <div className="mb-2 flex items-center justify-between gap-2">
            <label className="text-sm font-medium text-[#464b44]">
              Choose variation
              {selectedVariant && (
                <span className="ml-1.5 font-semibold text-[#1c4532]">
                  : {selectedVariant.name}
                </span>
              )}
            </label>
            {selectedVariant?.sku && (
              <span className="font-mono-num text-xs text-[#7c7f77]">
                SKU: {selectedVariant.sku}
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {activeVariants.map((variant) => {
              const isSelected = selectedVariant?.id === variant.id;
              const vPrice = variant.price ?? product.price;
              const attrs =
                variant.attributes && typeof variant.attributes === 'object'
                  ? Object.entries(variant.attributes).filter(([, val]) => Boolean(val))
                  : [];
              return (
                <button
                  key={variant.id}
                  type="button"
                  onClick={() => selectVariant(variant)}
                  disabled={variant.stock_quantity === 0}
                  className={`
                    cursor-pointer rounded-lg border px-3.5 py-2 text-left text-sm transition-all
                    ${isSelected
                      ? 'border-[#1c4532] bg-[#1c4532] text-[#faf8f4]'
                      : 'border-[#e4dfd3] bg-white text-[#1d211d] hover:border-[#b08941]'
                    }
                    ${variant.stock_quantity === 0 ? 'cursor-not-allowed opacity-45 line-through' : ''}
                  `}
                >
                  <span className="block font-semibold leading-tight">{variant.name}</span>
                  <span
                    className={`font-mono-num mt-0.5 block text-xs ${
                      isSelected ? 'text-[#e8cf9b]' : 'text-[#595e56]'
                    }`}
                  >
                    {formatPrice(vPrice)}
                    {attrs.length > 0 && ` · ${attrs.map(([, v]) => v).join(' / ')}`}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Selected variant live price & stock summary when variants exist */}
      {hasVariants && selectedVariant && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#e4dfd3] bg-[#faf8f4] px-3.5 py-2.5 text-sm">
          <span className="text-[#464b44]">
            Selected: <strong className="text-[#1d211d]">{selectedVariant.name}</strong>
          </span>
          <span className="font-mono-num font-bold text-[#1c4532]">
            {formatPrice(currentPrice)}
          </span>
        </div>
      )}

      {/* Quantity + Add to Cart + Buy Now */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-stretch">
        <div className="inline-flex h-12 shrink-0 items-center self-start rounded-lg border border-[#e4dfd3] bg-white">
          <button
            type="button"
            onClick={() => setQuantity(Math.max(1, quantity - 1))}
            disabled={isOutOfStock || quantity <= 1}
            aria-label="Decrease quantity"
            className="flex h-full w-10 cursor-pointer items-center justify-center text-[#464b44] hover:bg-[#f2ede3] disabled:cursor-not-allowed disabled:opacity-40"
          >
            −
          </button>
          <span className="font-mono-num w-10 text-center text-sm font-semibold text-[#1d211d]">
            {quantity}
          </span>
          <button
            type="button"
            onClick={() => setQuantity(Math.min(currentStock, quantity + 1))}
            disabled={isOutOfStock || quantity >= currentStock}
            aria-label="Increase quantity"
            className="flex h-full w-10 cursor-pointer items-center justify-center text-[#464b44] hover:bg-[#f2ede3] disabled:cursor-not-allowed disabled:opacity-40"
          >
            +
          </button>
        </div>

        <div className="grid flex-1 grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleAddToCart}
            disabled={isOutOfStock}
            className={`
              h-12 cursor-pointer whitespace-nowrap rounded-lg border px-4 text-sm font-semibold transition-all
              ${added
                ? 'border-[#b08941] bg-[#b08941] text-white'
                : isOutOfStock
                  ? 'cursor-not-allowed border-[#e4dfd3] bg-[#f2ede3] text-[#7c7f77]'
                  : 'border-[#1c4532] bg-white text-[#1c4532] hover:bg-[#edf3ef] active:scale-[0.98]'
              }
            `}
          >
            {added ? 'Added!' : isOutOfStock ? 'Sold out' : 'Add to cart'}
          </button>

          <button
            type="button"
            onClick={handleBuyNow}
            disabled={isOutOfStock}
            className={`
              h-12 cursor-pointer whitespace-nowrap rounded-lg px-4 text-sm font-semibold transition-all
              ${isOutOfStock
                ? 'cursor-not-allowed bg-[#e4dfd3] text-[#7c7f77]'
                : 'bg-[#1c4532] text-[#faf8f4] hover:bg-[#153526] active:scale-[0.98]'
              }
            `}
          >
            {isOutOfStock ? 'Unavailable' : 'Buy now'}
          </button>
        </div>
      </div>

      {/* Low stock warning */}
      {currentStock > 0 && currentStock <= 5 && (
        <p className="text-sm font-medium text-[#b45309]">
          Only {currentStock} left in stock
        </p>
      )}
    </div>
  );
}
