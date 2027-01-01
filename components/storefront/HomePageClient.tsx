'use client';

import { useEffect, useMemo, useState } from 'react';
import Footer from '@/components/storefront/Footer';
import HomepageShowcase from '@/components/storefront/HomepageShowcase';
import { useCatalog } from '@/lib/store/use-catalog';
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
import type { Category, Product } from '@/types';
import type { StorefrontDisplayConfig } from '@/lib/storefront-display';

type PublishedCmsResponse = {
  document?: unknown;
  media?: unknown;
};

type CmsMediaResponse = CmsSectionMedia & {
  id: string;
  content_type: string;
  byte_size: number;
};

interface HomePageClientProps {
  initialProducts: Product[];
  initialCategories: Category[];
  initialDisplay?: StorefrontDisplayConfig;
}

export default function HomePageClient({
  initialProducts,
  initialCategories,
  initialDisplay,
}: HomePageClientProps) {
  const [cmsDocument, setCmsDocument] = useState<HomepageDocument | null>(null);
  const [cmsMedia, setCmsMedia] = useState<Map<string, CmsSectionMedia>>(new Map());
  const { products, categories, display, loading, error } = useCatalog({
    products: initialProducts,
    categories: initialCategories,
    display: initialDisplay,
  });

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/cms/homepage', {
      signal: controller.signal,
      cache: 'no-store',
    })
      .then(async (response) => {
        if (!response.ok) return null;
        return (await response.json()) as PublishedCmsResponse;
      })
      .then((result) => {
        if (!result) return;
        const document = parseHomepageDocument(result.document);
        if (!document) return;
        // Remove legacy dev-project featured_products block from the top CMS area;
        // Featured & Offers are now managed from /admin/display.
        const filteredDocument: HomepageDocument = {
          ...document,
          sections: document.sections.filter((section) => section.type !== 'featured_products'),
        };

        const referencedIds = new Set(getVisibleSectionMediaIds(filteredDocument));
        const media = new Map<string, CmsSectionMedia>();
        if (Array.isArray(result.media)) {
          for (const value of result.media) {
            if (!isCmsMediaResponse(value) || !referencedIds.has(value.id)) continue;
            media.set(value.id, { url: value.url, alt_text: value.alt_text });
          }
        }
        setCmsDocument(filteredDocument);
        setCmsMedia(media);
      })
      .catch((cause: unknown) => {
        if (cause instanceof Error && cause.name !== 'AbortError') {
          console.error('Published CMS homepage could not be loaded');
        }
      });

    return () => controller.abort();
  }, []);

  const activeProducts = useMemo(
    () => products.filter((product) => product.is_active),
    [products]
  );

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

  if (loading) {
    return (
      <>
        <main className="mx-auto max-w-6xl space-y-10 px-4 py-8">
          <div className="aspect-[16/6] w-full animate-pulse rounded-2xl bg-[#e4dfd3]" />
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[...Array(4)].map((_, index) => (
              <div key={index} className="h-16 animate-pulse rounded-lg bg-[#e4dfd3]/70" />
            ))}
          </div>
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4">
            {[...Array(8)].map((_, index) => (
              <div key={index} className="animate-pulse">
                <div className="mb-3 aspect-square rounded-xl bg-[#e4dfd3]" />
                <div className="mb-2 h-4 w-3/4 rounded bg-[#e4dfd3]" />
                <div className="h-4 w-1/3 rounded bg-[#e4dfd3]" />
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
        <main className="mx-auto max-w-6xl px-4 py-16 text-center text-[#595e56]" role="alert">
          {error}
        </main>
        <Footer />
      </>
    );
  }

  return (
    <>
      <main className="space-y-12 pb-16 pt-6 sm:space-y-14 sm:pt-8">
        {cmsDocument && (
          <HomepageSections
            document={cmsDocument}
            media={cmsMedia}
            products={featuredProducts}
            categories={categories}
          />
        )}

        <HomepageShowcase products={products} categories={categories} display={display} />
      </main>
      <Footer />
    </>
  );
}

function isCmsMediaResponse(value: unknown): value is CmsMediaResponse {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const media = value as Record<string, unknown>;
  return (
    typeof media.id === 'string' &&
    typeof media.url === 'string' &&
    media.url === `/api/cms/media/${media.id}` &&
    typeof media.content_type === 'string' &&
    ['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(media.content_type) &&
    typeof media.byte_size === 'number' &&
    Number.isInteger(media.byte_size) &&
    media.byte_size > 0 &&
    media.byte_size <= 10 * 1024 * 1024 &&
    typeof media.alt_text === 'string' &&
    media.alt_text.length <= 500
  );
}
