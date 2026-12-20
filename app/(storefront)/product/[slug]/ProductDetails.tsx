'use client';

import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { formatPrice } from '@/lib/utils';
import type { Product, ProductVariant } from '@/types';
import ProductVariantSelectorMinimal from '@/components/storefront/ProductVariantSelectorMinimal';

type Props = {
  product: Product & { images: NonNullable<Product['images']>; variants: ProductVariant[] };
};

export default function ProductDetails({ product }: Props) {
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [failedImageIds, setFailedImageIds] = useState<Set<string>>(new Set());
  const images = [...product.images].sort((a, b) =>
    a.position - b.position ||
    a.created_at.localeCompare(b.created_at) ||
    a.id.localeCompare(b.id)
  );
  const mainImage = images[selectedImageIndex] || images[0];
  const activeVariants = product.variants.filter((variant) => variant.is_active);
  const isAvailable = activeVariants.length
    ? activeVariants.some((variant) => variant.stock_quantity > 0)
    : product.stock_quantity > 0;

  return (
    <main className="max-w-6xl mx-auto px-4 py-8">
      <nav className="text-sm text-gray-500 mb-6">
        <Link href="/" className="hover:text-gray-900">Home</Link>
        <span className="mx-2">/</span>
        <span className="text-gray-900">{product.name}</span>
      </nav>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <div>
          <div className="relative aspect-square bg-gray-100 rounded-xl overflow-hidden">
            {mainImage?.url && !failedImageIds.has(mainImage.id) ? (
              <Image
                src={mainImage.url}
                alt={mainImage.alt_text || `${product.name} - image ${selectedImageIndex + 1}`}
                fill
                sizes="(min-width: 768px) 50vw, 100vw"
                unoptimized
                className="w-full h-full object-contain"
                onError={() => setFailedImageIds((current) => new Set(current).add(mainImage.id))}
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-gray-400">
                No product image available
              </div>
            )}
          </div>

          {images.length > 1 && (
            <div className="mt-4 flex gap-3 overflow-x-auto pb-2">
              {images.map((image, index) => (
                <button
                  key={image.id}
                  type="button"
                  onClick={() => setSelectedImageIndex(index)}
                  aria-label={`View product image ${index + 1}`}
                  aria-pressed={selectedImageIndex === index}
                  className={`relative h-16 w-16 shrink-0 overflow-hidden rounded-lg border-2 sm:h-20 sm:w-20 ${
                    selectedImageIndex === index ? 'border-black' : 'border-gray-200 hover:border-gray-400'
                  }`}
                >
                  {image.url && !failedImageIds.has(image.id) ? (
                    <Image
                      src={image.url}
                      alt={image.alt_text || `${product.name} thumbnail ${index + 1}`}
                      fill
                      sizes="80px"
                      unoptimized
                      className="object-cover"
                      onError={() => setFailedImageIds((current) => new Set(current).add(image.id))}
                    />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center bg-gray-100 text-xs text-gray-400">
                      No image
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        <div>
          {product.category && (
            <Link
              href={`/products?category=${encodeURIComponent(product.category.slug)}`}
              className="text-sm text-gray-500 hover:text-gray-700 uppercase tracking-wide"
            >
              {product.category.name}
            </Link>
          )}

          <h1 className="text-2xl font-semibold text-gray-900 mt-1 mb-4">{product.name}</h1>
          <div className="flex items-center gap-3 mb-6">
            <span className="text-2xl font-bold text-gray-900">{formatPrice(product.price)}</span>
            {product.compare_at_price && (
              <span className="text-lg text-gray-400 line-through">
                {formatPrice(product.compare_at_price)}
              </span>
            )}
          </div>

          <div className="flex gap-2 mb-6">
            {product.type === 'digital' && (
              <span className="px-2 py-1 text-xs bg-blue-50 text-blue-600 rounded">Digital</span>
            )}
            {isAvailable ? (
              <span className="px-2 py-1 text-xs bg-green-50 text-green-600 rounded">In stock</span>
            ) : (
              <span className="px-2 py-1 text-xs bg-red-50 text-red-600 rounded">Sold out</span>
            )}
          </div>

          <div className="border-t border-gray-100 pt-6 mb-6">
            <ProductVariantSelectorMinimal product={product} variants={activeVariants} />
          </div>

          {product.description && (
            <div className="border-t border-gray-100 pt-6">
              <h2 className="text-sm font-medium text-gray-900 mb-2">Description</h2>
              <p className="text-sm text-gray-600 whitespace-pre-wrap">{product.description}</p>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
