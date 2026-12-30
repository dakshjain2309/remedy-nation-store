'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { formatPrice } from '@/lib/utils';
import { useCatalog } from '@/lib/store/use-catalog';
import ProductImageGallery from '@/components/storefront/ProductImageGallery';
import ProductVariantSelectorMinimal from '@/components/storefront/ProductVariantSelectorMinimal';
import Footer from '@/components/storefront/Footer';
import type { ProductVariant } from '@/types';

export default function ProductPage() {
  const params = useParams();
  const slug = params.slug as string;
  const [mounted, setMounted] = useState(false);
  const [activeVariant, setActiveVariant] = useState<ProductVariant | null>(null);
  const { products, loading, error } = useCatalog();

  useEffect(() => {
    const id = window.requestAnimationFrame(() => setMounted(true));
    return () => window.cancelAnimationFrame(id);
  }, []);

  const product = products.find((p) => p.slug === slug && p.is_active);
  const activeVariants = (product?.variants || []).filter((v) => v.is_active);
  const selectedVariant =
    activeVariant && activeVariants.some((v) => v.id === activeVariant.id)
      ? activeVariant
      : activeVariants[0] ?? null;

  const displayPrice = selectedVariant?.price ?? product?.price ?? 0;
  const displayStock = selectedVariant?.stock_quantity ?? product?.stock_quantity ?? 0;
  const displaySku = selectedVariant?.sku || product?.sku || '';

  if (!mounted || loading) {
    return (
      <>
        <main className="mx-auto max-w-6xl px-4 py-8">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
            <div className="aspect-square animate-pulse rounded-xl bg-[#e4dfd3]" />
            <div className="space-y-4">
              <div className="h-4 w-1/4 rounded bg-[#e4dfd3]" />
              <div className="h-8 w-3/4 rounded bg-[#e4dfd3]" />
              <div className="h-8 w-1/3 rounded bg-[#e4dfd3]" />
            </div>
          </div>
        </main>
        <Footer />
      </>
    );
  }

  if (error) {
    return (
      <>
        <main className="mx-auto max-w-6xl px-4 py-8 text-center text-[#595e56]" role="alert">
          {error}
        </main>
        <Footer />
      </>
    );
  }

  if (!product) {
    return (
      <>
        <main className="mx-auto max-w-6xl px-4 py-12 text-center">
          <h1 className="font-display mb-4 text-3xl font-semibold text-[#1c4532]">
            Product not found
          </h1>
          <Link href="/" className="text-sm font-medium text-[#1c4532] hover:text-[#b08941] hover:underline">
            Back to store
          </Link>
        </main>
        <Footer />
      </>
    );
  }

  return (
    <>
      <main className="mx-auto max-w-6xl px-4 py-8">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-2 text-sm text-[#595e56]">
          <Link href="/" className="hover:text-[#1c4532] hover:underline">Home</Link>
          <span aria-hidden="true">/</span>
          {product.category && (
            <>
              <Link
                href={`/products?category=${encodeURIComponent(product.category.slug)}`}
                className="hover:text-[#1c4532] hover:underline"
              >
                {product.category.name}
              </Link>
              <span aria-hidden="true">/</span>
            </>
          )}
          <span className="text-[#1d211d]">{product.name}</span>
        </nav>

        <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:gap-12">
          {/* Interactive Multi-Photo Gallery */}
          <ProductImageGallery
            key={product.id}
            images={product.images || []}
            productName={product.name}
          />

          {/* Product Details */}
          <div>
            {product.category && (
              <Link
                href={`/products?category=${encodeURIComponent(product.category.slug)}`}
                className="text-xs font-semibold uppercase tracking-widest text-[#b08941] hover:text-[#1c4532]"
              >
                {product.category.name}
              </Link>
            )}

            <h1 className="font-display mt-1.5 mb-4 text-3xl font-semibold leading-tight text-[#1c4532] sm:text-4xl">
              {product.name}
            </h1>

            <div className="mb-6 flex flex-wrap items-baseline gap-3">
              <span className="font-mono-num text-2xl font-bold text-[#1c4532]">
                {formatPrice(displayPrice)}
              </span>
              {product.compare_at_price && product.compare_at_price > displayPrice && (
                <span className="font-mono-num text-lg text-[#7c7f77] line-through">
                  {formatPrice(product.compare_at_price)}
                </span>
              )}
              {displaySku && (
                <span className="font-mono-num text-xs text-[#7c7f77]">
                  SKU: {displaySku}
                </span>
              )}
            </div>

            {/* Status indicators */}
            <div className="mb-6 flex flex-wrap gap-2">
              {product.type === 'digital' && (
                <span className="rounded bg-[#f2ede3] px-2.5 py-1 text-xs font-medium text-[#1d211d]">
                  Digital
                </span>
              )}
              {displayStock > 0 ? (
                <span className="rounded bg-[#edf3ef] px-2.5 py-1 text-xs font-semibold text-[#1c4532]">
                  In stock
                </span>
              ) : (
                <span className="rounded bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700">
                  Sold out
                </span>
              )}
              {activeVariants.length > 0 && (
                <span className="rounded bg-[#f5efe2] px-2.5 py-1 text-xs font-medium text-[#8c6a2b]">
                  {activeVariants.length} {activeVariants.length === 1 ? 'variation' : 'variations'}
                </span>
              )}
            </div>

            <div className="mb-6 border-t border-[#e4dfd3] pt-6">
              <ProductVariantSelectorMinimal
                product={product}
                variants={product.variants || []}
                onVariantChange={setActiveVariant}
              />
            </div>

            {/* Description */}
            {product.description && (
              <div className="border-t border-[#e4dfd3] pt-6">
                <h2 className="mb-2 text-sm font-semibold text-[#1c4532]">Description</h2>
                <p className="whitespace-pre-wrap text-sm leading-7 text-[#464b44]">
                  {product.description}
                </p>
              </div>
            )}
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
