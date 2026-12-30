'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import Footer from '@/components/storefront/Footer';
import { formatPrice } from '@/lib/utils';
import { useCatalog } from '@/lib/store/use-catalog';
import AddToCartMinimal from '@/components/storefront/AddToCartMinimal';
import HomepageSections, {
  type CmsPreviewProduct,
  type CmsSectionMedia,
} from '@/components/cms/HomepageSections';
import {
  getVisibleFeaturedProductIds,
  getVisibleSectionMediaIds,
  parseHomepageDocument,
  type HomepageDocument,
} from '@/lib/cms/homepage-document';
import type { Product } from '@/types';

type PublishedCmsResponse = {
  document?: unknown;
  media?: unknown;
};

type CmsMediaResponse = CmsSectionMedia & {
  id: string;
  content_type: string;
  byte_size: number;
};

export default function HomePage() {
  const [cmsDocument, setCmsDocument] = useState<HomepageDocument | null>(null);
  const [cmsMedia, setCmsMedia] = useState<Map<string, CmsSectionMedia>>(new Map());
  const { products, categories, loading, error } = useCatalog();

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/cms/homepage', {
      signal: controller.signal,
      cache: 'no-store',
    })
      .then(async (response) => {
        if (!response.ok) return null;
        return await response.json() as PublishedCmsResponse;
      })
      .then((result) => {
        if (!result) return;
        const document = parseHomepageDocument(result.document);
        if (!document) return;

        const referencedIds = new Set(getVisibleSectionMediaIds(document));
        const media = new Map<string, CmsSectionMedia>();
        if (Array.isArray(result.media)) {
          for (const value of result.media) {
            if (!isCmsMediaResponse(value) || !referencedIds.has(value.id)) continue;
            media.set(value.id, { url: value.url, alt_text: value.alt_text });
          }
        }
        setCmsDocument(document);
        setCmsMedia(media);
      })
      .catch((cause: unknown) => {
        if (cause instanceof Error && cause.name !== 'AbortError') {
          console.error('Published CMS homepage could not be loaded');
        }
      });

    return () => controller.abort();
  }, []);

  const activeProducts = products.filter((product) => product.is_active);
  const productMap = useMemo(() => {
    return new Map<string, CmsPreviewProduct>(
      activeProducts.map((product: Product) => [
        product.id,
        {
          id: product.id,
          name: product.name,
          slug: product.slug,
          price: product.price,
          compare_at_price: product.compare_at_price,
          image: product.images?.[0]
            ? {
                url: product.images[0].url,
                alt_text: product.images[0].alt_text ?? product.name,
              }
            : undefined,
          cartProduct: product,
        },
      ])
    );
  }, [activeProducts]);

  const featuredProductIds = cmsDocument
    ? getVisibleFeaturedProductIds(cmsDocument)
    : [];
  const featuredProducts = new Map(
    featuredProductIds.flatMap((id) => {
      const product = productMap.get(id);
      return product ? [[id, product] as const] : [];
    })
  );
  const hasFeaturedProductSection = Boolean(
    cmsDocument?.sections.some(
      (section) => section.visible && section.type === 'featured_products'
    )
  );

  if (loading) {
    return (
      <>
        <main className="mx-auto max-w-6xl px-4 py-8">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {[...Array(8)].map((_, index) => (
              <div key={index} className="animate-pulse">
                <div className="mb-3 aspect-square rounded-lg bg-[#e4dfd3]" />
                <div className="mb-2 h-4 w-3/4 rounded bg-[#e4dfd3]" />
                <div className="h-4 w-1/4 rounded bg-[#e4dfd3]" />
              </div>
            ))}
          </div>
        </main>
        <Footer />
      </>
    );
  }

  if (error) {
    return (
      <>
        <main className="mx-auto max-w-6xl px-4 py-8 text-center" role="alert">
          {error}
        </main>
        <Footer />
      </>
    );
  }

  return (
    <>
      <main className="space-y-10 py-8">
        {cmsDocument && (
          <HomepageSections
            document={cmsDocument}
            media={cmsMedia}
            products={featuredProducts}
            categories={categories}
          />
        )}

        {!hasFeaturedProductSection && (
          <div className="mx-auto w-full max-w-6xl space-y-10 px-4">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {activeProducts.map((product) => (
              <article key={product.id} className="group">
                <Link
                  href={`/product/${encodeURIComponent(product.slug)}`}
                  aria-label={`View ${product.name}`}
                  className="block focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gray-900"
                >
                  <div className="relative mb-3 aspect-square overflow-hidden rounded-lg border border-[#e4dfd3] bg-[#f2ede3]">
                    {product.images?.[0] ? (
                      <Image
                        src={product.images[0].url}
                        alt={product.name}
                        fill
                        sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"
                        unoptimized
                        className="object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-[#b8b09e]">
                        <svg
                          className="h-12 w-12"
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={1}
                            d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6H6v12z"
                          />
                        </svg>
                      </div>
                    )}
                  </div>
                  <h2 className="truncate text-sm font-medium text-[#1d211d] group-hover:text-[#1c4532]">
                    {product.name}
                  </h2>
                  <div className="mt-1 flex items-center gap-2">
                    <span className="font-mono-num text-sm font-semibold text-[#1c4532]">
                      {formatPrice(product.price)}
                    </span>
                    {product.compare_at_price && (
                      <span className="font-mono-num text-xs text-[#7c7f77] line-through">
                        {formatPrice(product.compare_at_price)}
                      </span>
                    )}
                  </div>
                </Link>
                <div className="mt-2 flex justify-end">
                  <AddToCartMinimal product={product} />
                </div>
              </article>
            ))}
          </div>
          {activeProducts.length === 0 && (
            <p className="py-20 text-center text-[#595e56]">No products available</p>
          )}
          </div>
        )}
      </main>
      <Footer />
    </>
  );
}

function isCmsMediaResponse(value: unknown): value is CmsMediaResponse {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const media = value as Record<string, unknown>;
  return typeof media.id === 'string' &&
    typeof media.url === 'string' &&
    media.url === `/api/cms/media/${media.id}` &&
    typeof media.content_type === 'string' &&
    ['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(media.content_type) &&
    typeof media.byte_size === 'number' &&
    Number.isInteger(media.byte_size) &&
    media.byte_size > 0 &&
    media.byte_size <= 10 * 1024 * 1024 &&
    typeof media.alt_text === 'string' &&
    media.alt_text.length <= 500;
}
