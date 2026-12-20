'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useCartStore } from '@/lib/store/cart';
import type { Product } from '@/types';

interface Props {
  product: Product;
}

export default function AddToCartMinimal({ product }: Props) {
  const [added, setAdded] = useState(false);
  const [error, setError] = useState('');
  const addItem = useCartStore((state) => state.addItem);

  const hasVariants = Boolean(product.variants?.some((variant) => variant.is_active));
  const isOutOfStock = hasVariants
    ? !product.variants?.some((variant) => variant.is_active && variant.stock_quantity > 0)
    : product.stock_quantity < 1;

  const handleAdd = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isOutOfStock) return;

    setError('');
    if (!addItem(product)) {
      setError('This item is unavailable. Refresh the product details and try again.');
      return;
    }
    setAdded(true);
    setTimeout(() => setAdded(false), 1500);
  };

  if (isOutOfStock) {
    return (
      <span className="text-sm text-gray-400">Sold out</span>
    );
  }

  if (hasVariants) {
    return (
      <Link
        href={`/product/${product.slug}`}
        className="px-3 py-2 text-sm font-medium border border-gray-300 rounded-lg hover:border-black"
      >
        Choose
      </Link>
    );
  }

  return (
    <div className="shrink-0">
      <button
        onClick={handleAdd}
        className={`
        px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200
        ${added
          ? 'bg-green-500 text-white scale-95'
          : 'bg-black text-white hover:bg-gray-800 active:scale-95'
        }
      `}
      >
        {added ? 'Added!' : 'Add'}
      </button>
      {error && <span role="alert" className="block text-xs text-red-600">{error}</span>}
    </div>
  );
}
