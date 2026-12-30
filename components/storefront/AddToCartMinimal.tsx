'use client';

import { useState } from 'react';
import { useCartStore } from '@/lib/store/cart';
import type { Product } from '@/types';

interface Props {
  product: Product;
}

export default function AddToCartMinimal({ product }: Props) {
  const [added, setAdded] = useState(false);
  const addItem = useCartStore((state) => state.addItem);

  const isOutOfStock = product.stock_quantity < 1;

  const handleAdd = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isOutOfStock) return;

    addItem(product);
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1500);
  };

  if (isOutOfStock) {
    return (
      <span className="text-xs font-medium uppercase tracking-wide text-[#7c7f77]">
        Sold out
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={handleAdd}
      className={`
        cursor-pointer rounded-lg px-4 py-2 text-sm font-medium transition-all duration-200
        ${added
          ? 'scale-95 bg-[#b08941] text-white'
          : 'bg-[#1c4532] text-[#faf8f4] hover:bg-[#153526] active:scale-95'
        }
      `}
    >
      {added ? 'Added!' : 'Add'}
    </button>
  );
}
