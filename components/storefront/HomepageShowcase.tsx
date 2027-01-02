'use client';

import { useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import AddToCartMinimal from '@/components/storefront/AddToCartMinimal';
import { formatPrice } from '@/lib/utils';
import {
  EMPTY_STOREFRONT_DISPLAY,
  getManualFeaturedProducts,
  getOfferProductsOrdered,
  type StorefrontDisplayConfig,
} from '@/lib/storefront-display';
import type { Category, Product } from '@/types';

const WHATSAPP_URL =
  'https://wa.me/919069315737?text=' +
  encodeURIComponent(
    'Hi Remedy Nation, I would like guidance choosing the right Vastu remedy for my space.'
  );
const INSTAGRAM_URL = 'https://www.instagram.com/remedynationn/';
const FACEBOOK_URL =
  'https://www.facebook.com/people/Remedy-Nation/61581710864589/?mibextid=wwXIfr&rdid=4L5BOuOJfmITcsLA&share_url=https%3A%2F%2Fwww.facebook.com%2Fshare%2F1CDenRKwWE%2F%3Fmibextid%3DwwXIfr';

interface HomepageShowcaseProps {
  products: Product[];
  categories: Category[];
  display?: StorefrontDisplayConfig;
}

const CUSTOMER_REVIEWS = [
  {
    id: 'rev-1',
    quote:
      'The copper and iron Vastu strips arrived neatly coiled and properly labelled with accurate gauge and finish. Packed securely so nothing bent during transit.',
    author: 'Rajesh Sharma',
    location: 'Jaipur',
  },
  {
    id: 'rev-2',
    quote:
      'Ordered a brass idol and crystal set for our new office entrance. The craftsmanship feels solid and authentic, and the WhatsApp team quickly clarified sizing.',
    author: 'Meenakshi Verma',
    location: 'Gurugram',
  },
  {
    id: 'rev-3',
    quote:
      'Smooth ordering experience with Cash on Delivery and prompt dispatch from Delhi. Everything was bubble-wrapped carefully inside a sturdy box.',
    author: 'Siddharth Kulkarni',
    location: 'Pune',
  },
];

const QUICK_FAQS = [
  {
    question: 'Are Remedy Nation products authentic and quality-checked?',
    answer:
      'Yes. Every copper, brass, iron, crystal, and decor piece is inspected for finish, dimensions, and packaging quality by our team at Rishabh Trading Company before dispatch.',
  },
  {
    question: 'How long does shipping take across India?',
    answer:
      'Orders are dispatched from Delhi (110032). Standard pan-India delivery typically takes 3–7 business days depending on your pin code, and tracking details are shared once shipped.',
  },
  {
    question: 'Do you offer Cash on Delivery (COD)?',
    answer:
      'Yes, Cash on Delivery is available on eligible orders across India. You can review available payment options directly at checkout.',
  },
  {
    question: 'Can I get help choosing the right strip metal or product size?',
    answer:
      'Of course. Message us on WhatsApp at +91 90693 15737 with your requirement or space details and our team will guide you on sizes, metals, and variants.',
  },
  {
    question: 'Do you accept bulk orders for Vastu consultants or studios?',
    answer:
      'Yes, we supply bulk quantities of strips, helixes, studs, and traditional decor for consultants and architects. Reach out via WhatsApp or email remedynationn@gmail.com for bulk quotes.',
  },
];

const TRUST_ITEMS = [
  {
    title: 'Quality-Checked Remedies',
    description: 'Inspected brass, copper & crystal pieces',
    icon: (
      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 3l7 3.5v5.25c0 4.4-2.95 8.1-7 9.25-4.05-1.15-7-4.85-7-9.25V6.5L12 3z" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M9.25 12.25l1.9 1.9 3.8-4.1" />
      </svg>
    ),
  },
  {
    title: 'Pan-India Delivery',
    description: 'Carefully packed & dispatched from Delhi',
    icon: (
      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 7.5h11v9H3zM14 10.5h3.5l3.5 3.5v2.5H14z" />
        <circle cx="7.5" cy="17.5" r="2" />
        <circle cx="17.5" cy="17.5" r="2" />
      </svg>
    ),
  },
  {
    title: 'Cash on Delivery',
    description: 'Pay conveniently at your doorstep',
    icon: (
      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} aria-hidden="true">
        <rect x="2.5" y="6" width="19" height="12" rx="2" />
        <circle cx="12" cy="12" r="2.75" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M6.5 9.5h.01M17.5 14.5h.01" />
      </svg>
    ),
  },
  {
    title: 'Direct WhatsApp Support',
    description: 'Quick guidance on sizes & selection',
    icon: (
      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M20.5 11.75c0 4.55-3.8 8.25-8.5 8.25-1.35 0-2.63-.3-3.77-.85L3.5 20.5l1.4-4.12A8.02 8.02 0 013.5 11.75C3.5 7.2 7.3 3.5 12 3.5s8.5 3.7 8.5 8.25z" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M9.5 10.5c.3 1.4 1.6 3.1 3.5 3.9l1-.9c.3-.3.7-.3 1.1-.1l1.2.7" />
      </svg>
    ),
  },
];

function getDiscountPercent(price: number, compareAt: number | null): number {
  if (!compareAt || compareAt <= price) return 0;
  return Math.round(((compareAt - price) / compareAt) * 100);
}

function CuratedProductCard({ product }: { product: Product }) {
  const discount = getDiscountPercent(product.price, product.compare_at_price);
  const imageUrl = product.images?.[0]?.url;

  return (
    <article className="group flex h-full flex-col">
      <Link
        href={`/product/${encodeURIComponent(product.slug)}`}
        aria-label={`View ${product.name}`}
        className="block flex-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1c4532]"
      >
        <div className="relative mb-3 aspect-square overflow-hidden rounded-xl border border-[#e4dfd3] bg-[#f2ede3]">
          {imageUrl ? (
            <Image
              src={imageUrl}
              alt={product.images?.[0]?.alt_text || product.name}
              fill
              sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 70vw"
              unoptimized
              className="object-cover transition-transform duration-300 group-hover:scale-105"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-[#f2ede3] text-[#b8b09e]">
              <svg className="h-10 w-10" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12z" />
              </svg>
            </div>
          )}
        </div>
        {product.category?.name && (
          <p className="mb-1 truncate text-[11px] font-medium uppercase tracking-[0.12em] text-[#7c7f77]">
            {product.category.name}
          </p>
        )}
        <h3 className="line-clamp-2 min-h-[2.5rem] text-sm font-medium leading-5 text-[#1d211d] group-hover:text-[#1c4532]">
          {product.name}
        </h3>
        <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="font-mono-num text-sm font-semibold text-[#1c4532]">
            {formatPrice(product.price)}
          </span>
          {product.compare_at_price && product.compare_at_price > product.price && (
            <span className="font-mono-num text-xs text-[#7c7f77] line-through">
              {formatPrice(product.compare_at_price)}
            </span>
          )}
          {discount > 0 && (
            <span className="text-xs font-medium text-[#8c6c2d]">
              · Save {discount}%
            </span>
          )}
        </div>
      </Link>
      <div className="mt-3 flex items-center justify-between gap-2 pt-1">
        <span className="text-xs text-[#7c7f77]">
          {product.stock_quantity > 0 ? 'In stock' : 'Out of stock'}
        </span>
        <AddToCartMinimal product={product} />
      </div>
    </article>
  );
}

function ProductRow({
  eyebrow,
  title,
  viewAllHref,
  viewAllLabel,
  products,
}: {
  eyebrow: string;
  title: string;
  viewAllHref: string;
  viewAllLabel: string;
  products: Product[];
}) {
  const railRef = useRef<HTMLDivElement>(null);
  const canScroll = products.length > 4;

  const scrollRail = (direction: 'prev' | 'next') => {
    const node = railRef.current;
    if (!node) return;
    const distance = Math.max(node.clientWidth * 0.75, 280);
    node.scrollBy({
      left: direction === 'next' ? distance : -distance,
      behavior: 'smooth',
    });
  };

  if (products.length === 0) return null;

  return (
    <section className="mx-auto w-full max-w-6xl px-4">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-[#e4dfd3] pb-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8c6c2d]">
            {eyebrow}
          </p>
          <h2 className="font-display mt-1 text-3xl font-semibold leading-tight text-[#1c4532] sm:text-4xl">
            {title}
          </h2>
        </div>
        <div className="flex items-center gap-4">
          {canScroll && (
            <div className="hidden items-center gap-2 sm:flex">
              <button
                type="button"
                onClick={() => scrollRail('prev')}
                aria-label={`Scroll ${title} left`}
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[#d9d4c7] bg-[#faf8f4] text-[#1c4532] transition-colors hover:border-[#1c4532] hover:bg-[#f2ede3]"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 18l-6-6 6-6" />
                </svg>
              </button>
              <button
                type="button"
                onClick={() => scrollRail('next')}
                aria-label={`Scroll ${title} right`}
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[#d9d4c7] bg-[#faf8f4] text-[#1c4532] transition-colors hover:border-[#1c4532] hover:bg-[#f2ede3]"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 18l6-6-6-6" />
                </svg>
              </button>
            </div>
          )}
          <Link
            href={viewAllHref}
            className="text-sm font-medium text-[#1c4532] underline-offset-4 transition-colors hover:text-[#8c6c2d] hover:underline"
          >
            {viewAllLabel} →
          </Link>
        </div>
      </div>

      {canScroll ? (
        <div
          ref={railRef}
          className="-mx-4 flex snap-x snap-mandatory gap-5 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0 [scrollbar-width:thin]"
        >
          {products.map((product) => (
            <div
              key={product.id}
              className="w-[68%] shrink-0 snap-start sm:w-[42%] lg:w-[calc(25%-0.9375rem)]"
            >
              <CuratedProductCard product={product} />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4">
          {products.map((product) => (
            <CuratedProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </section>
  );
}

export default function HomepageShowcase({
  products,
  categories,
  display = EMPTY_STOREFRONT_DISPLAY,
}: HomepageShowcaseProps) {
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  const activeProducts = useMemo(
    () => products.filter((p) => p.is_active),
    [products]
  );

  const activeCategories = useMemo(
    () => categories.filter((c) => c.is_active),
    [categories]
  );

  const categoryTiles = useMemo(() => {
    return activeCategories.map((category) => {
      const productFallbackImage = activeProducts.find(
        (p) => p.category_id === category.id && p.images?.[0]?.url
      )?.images?.[0]?.url;

      return {
        category,
        imageUrl: category.image_url || productFallbackImage || null,
      };
    });
  }, [activeCategories, activeProducts]);

  const featuredProducts = useMemo(() => {
    return getManualFeaturedProducts(activeProducts, display);
  }, [activeProducts, display]);

  const popularProducts = useMemo(() => {
    if (featuredProducts.length > 0) {
      const featuredSet = new Set(featuredProducts.map((p) => p.id));
      const nonFeatured = activeProducts.filter((p) => !featuredSet.has(p.id));
      if (nonFeatured.length === 0) {
        return [];
      }
      return nonFeatured.slice(0, 8);
    }
    return activeProducts.slice(0, 8);
  }, [activeProducts, featuredProducts]);

  const offerProducts = useMemo(() => {
    return getOfferProductsOrdered(activeProducts, display).slice(0, 12);
  }, [activeProducts, display]);

  return (
    <div className="space-y-16 sm:space-y-20">
      {/* 1. Trust & Quality Bar */}
      <section className="mx-auto w-full max-w-6xl px-4" aria-label="Store assurances">
        <div className="grid grid-cols-2 divide-x divide-y divide-[#e4dfd3] border-y border-[#e4dfd3] bg-[#faf8f4] lg:grid-cols-4 lg:divide-y-0">
          {TRUST_ITEMS.map((item) => (
            <div key={item.title} className="flex items-start gap-3 px-4 py-5 sm:px-5">
              <span className="mt-0.5 shrink-0 text-[#8c6c2d]">{item.icon}</span>
              <div className="min-w-0">
                <h2 className="text-xs font-semibold uppercase tracking-[0.08em] text-[#1c4532] sm:text-[13px]">
                  {item.title}
                </h2>
                <p className="mt-0.5 text-xs leading-5 text-[#595e56]">
                  {item.description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 2. Shop by Category Strip */}
      {categoryTiles.length > 0 && (
        <section className="mx-auto w-full max-w-6xl px-4">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-[#e4dfd3] pb-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8c6c2d]">
                Browse Catalog
              </p>
              <h2 className="font-display mt-1 text-3xl font-semibold leading-tight text-[#1c4532] sm:text-4xl">
                Shop by Category
              </h2>
            </div>
            <Link
              href="/products"
              className="text-sm font-medium text-[#1c4532] underline-offset-4 transition-colors hover:text-[#8c6c2d] hover:underline"
            >
              View all products →
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {categoryTiles.map(({ category, imageUrl }) => (
              <Link
                key={category.id}
                href={`/products?category=${encodeURIComponent(category.slug)}`}
                className="group block focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1c4532]"
              >
                <div className="relative mb-2.5 aspect-square overflow-hidden rounded-xl border border-[#e4dfd3] bg-[#f2ede3]">
                  {imageUrl ? (
                    <Image
                      src={imageUrl}
                      alt={category.name}
                      fill
                      sizes="(min-width: 1024px) 20vw, (min-width: 640px) 33vw, 50vw"
                      unoptimized
                      className="object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center bg-[#f2ede3] text-[#8c6c2d]">
                      <span className="font-display text-3xl font-semibold">
                        {category.name.trim().slice(0, 1).toUpperCase()}
                      </span>
                    </div>
                  )}
                </div>
                <h3 className="text-sm font-medium text-[#1d211d] transition-colors group-hover:text-[#1c4532]">
                  {category.name}
                </h3>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* 4. Featured Products (manually selected from Admin), Offers & Popular Products */}
      {activeProducts.length > 0 ? (
        <div className="space-y-16">
          {featuredProducts.length > 0 && (
            <ProductRow
              eyebrow="Handpicked Remedies"
              title="Featured Products"
              viewAllHref="/products?featured=true"
              viewAllLabel="View all featured"
              products={featuredProducts}
            />
          )}
          {offerProducts.length > 0 && (
            <ProductRow
              eyebrow="Special Pricing"
              title="Offers & Value Finds"
              viewAllHref="/products?offers=true"
              viewAllLabel="View all offers"
              products={offerProducts}
            />
          )}
          {popularProducts.length > 0 && (
            <ProductRow
              eyebrow="Explore Catalog"
              title="Popular Products"
              viewAllHref="/products"
              viewAllLabel="Shop all products"
              products={popularProducts}
            />
          )}
        </div>
      ) : (
        <section className="mx-auto w-full max-w-6xl px-4">
          <div className="rounded-xl border border-dashed border-[#d9d4c7] bg-[#f2ede3]/50 px-6 py-14 text-center">
            <h2 className="font-display text-2xl font-semibold text-[#1c4532]">
              New Vastu remedies are being added
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-[#595e56]">
              Reach out on WhatsApp for product availability, custom strip lengths, or bulk inquiries.
            </p>
            <a
              href={WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-5 inline-flex items-center justify-center rounded-lg bg-[#1c4532] px-5 py-2.5 text-sm font-medium text-[#faf8f4] transition-colors hover:bg-[#153526]"
            >
              Ask on WhatsApp
            </a>
          </div>
        </section>
      )}

      {/* 5. Why Remedy Nation / Brand Story */}
      <section className="mx-auto w-full max-w-6xl px-4">
        <div className="grid items-stretch overflow-hidden rounded-2xl border border-[#e4dfd3] bg-[#f2ede3]/75 lg:grid-cols-2">
          <div className="relative aspect-[4/3] w-full overflow-hidden lg:aspect-auto lg:h-full lg:min-h-[420px]">
            <Image
              src="/images/homepage/brand-story.jpg"
              alt="Authentic brass Vastu remedies, coiled copper strips, pyramid, and kraft packaging on travertine stone"
              fill
              sizes="(min-width: 1024px) 50vw, 100vw"
              unoptimized
              className="object-cover"
            />
          </div>
          <div className="flex flex-col justify-center p-7 sm:p-10 lg:p-12">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8c6c2d]">
              Our Story · Delhi 110032
            </p>
            <h2 className="font-display mt-2 text-3xl font-semibold leading-tight text-[#1c4532] sm:text-4xl">
              Authentic remedies, carefully checked before dispatch.
            </h2>
            <p className="mt-4 text-sm leading-7 text-[#464b44]">
              Operated by Rishabh Trading Company in Delhi, Remedy Nation supplies traditional Vastu remedies, directional metal strips, brass idols, and natural crystals crafted for everyday homes, offices, and consulting spaces.
            </p>
            <p className="mt-3 text-sm leading-7 text-[#464b44]">
              Every coil, figurine, and crystal is inspected for clean finishing and packed securely in protective cushioning so it arrives ready for placement.
            </p>

            <dl className="mt-6 grid grid-cols-1 gap-4 border-t border-[#d9d4c7] pt-6 sm:grid-cols-3">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-[0.1em] text-[#1c4532]">
                  Direct Sourcing
                </dt>
                <dd className="mt-1 text-xs leading-5 text-[#595e56]">
                  Reliable metals, crystals & traditional finishes
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-[0.1em] text-[#1c4532]">
                  Careful Packing
                </dt>
                <dd className="mt-1 text-xs leading-5 text-[#595e56]">
                  Protected coils, idols & fragile pieces
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-[0.1em] text-[#1c4532]">
                  Real Support
                </dt>
                <dd className="mt-1 text-xs leading-5 text-[#595e56]">
                  Direct phone, email & WhatsApp assistance
                </dd>
              </div>
            </dl>

            <div className="mt-7">
              <Link
                href="/about"
                className="inline-flex items-center gap-2 text-sm font-medium text-[#1c4532] underline-offset-4 transition-colors hover:text-[#8c6c2d] hover:underline"
              >
                Read more about Remedy Nation →
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* 6. Direct WhatsApp Consultation Banner */}
      <section className="mx-auto w-full max-w-6xl px-4">
        <div className="overflow-hidden rounded-2xl border border-[#b08941]/40 bg-[#1c4532] px-6 py-10 text-[#faf8f4] sm:px-10 sm:py-12">
          <div className="flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-2xl">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#e7d09c]">
                Personal Guidance
              </p>
              <h2 className="font-display mt-2 text-3xl font-semibold leading-tight text-[#faf8f4] sm:text-4xl">
                Not sure which remedy fits your space?
              </h2>
              <p className="mt-2.5 text-sm leading-6 text-[#faf8f4]/80 sm:text-base">
                Message our team on WhatsApp for quick help with directional strip metals, idol dimensions, or bulk orders.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <a
                href={WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-lg bg-[#faf8f4] px-5 py-3 text-sm font-semibold text-[#1c4532] transition-colors hover:bg-[#f2ede3]"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M20.5 11.75c0 4.55-3.8 8.25-8.5 8.25-1.35 0-2.63-.3-3.77-.85L3.5 20.5l1.4-4.12A8.02 8.02 0 013.5 11.75C3.5 7.2 7.3 3.5 12 3.5s8.5 3.7 8.5 8.25z" />
                </svg>
                Message on WhatsApp
              </a>
              <a
                href="tel:+919069315737"
                className="inline-flex items-center rounded-lg border border-[#faf8f4]/30 px-5 py-3 text-sm font-medium text-[#faf8f4] transition-colors hover:border-[#faf8f4]/70 hover:bg-[#153526]"
              >
                Call +91 90693 15737
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* 7. Customer Reviews & Quick FAQs */}
      <section className="mx-auto w-full max-w-6xl px-4">
        <div className="mb-12">
          <div className="mb-6 border-b border-[#e4dfd3] pb-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8c6c2d]">
              Customer Notes
            </p>
            <h2 className="font-display mt-1 text-3xl font-semibold leading-tight text-[#1c4532] sm:text-4xl">
              What Buyers Appreciate
            </h2>
          </div>

          <div className="grid gap-5 md:grid-cols-3">
            {CUSTOMER_REVIEWS.map((review) => (
              <article
                key={review.id}
                className="flex flex-col justify-between rounded-xl border border-[#e4dfd3] bg-white/85 p-6"
              >
                <div>
                  <div className="mb-3 flex items-center gap-0.5 text-[#b08941]" aria-label="5 out of 5 stars">
                    {Array.from({ length: 5 }).map((_, starIndex) => (
                      <svg
                        key={starIndex}
                        className="h-3.5 w-3.5 fill-current"
                        viewBox="0 0 20 20"
                        aria-hidden="true"
                      >
                        <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.286 3.957a1 1 0 00.95.69h4.162c.969 0 1.371 1.24.588 1.81l-3.367 2.447a1 1 0 00-.364 1.118l1.286 3.957c.3.921-.755 1.688-1.54 1.118l-3.367-2.447a1 1 0 00-1.175 0l-3.367 2.447c-.784.57-1.838-.197-1.539-1.118l1.285-3.957a1 1 0 00-.364-1.118L2.075 9.384c-.783-.57-.38-1.81.588-1.81h4.162a1 1 0 00.95-.69l1.274-3.957z" />
                      </svg>
                    ))}
                  </div>
                  <p className="text-sm leading-6 text-[#464b44]">
                    &ldquo;{review.quote}&rdquo;
                  </p>
                </div>
                <p className="mt-5 border-t border-[#e4dfd3] pt-3 text-xs font-medium text-[#1c4532]">
                  {review.author}{' '}
                  <span className="font-normal text-[#7c7f77]">· {review.location}</span>
                </p>
              </article>
            ))}
          </div>
        </div>

        <div className="grid gap-8 border-t border-[#e4dfd3] pt-12 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8c6c2d]">
              Helpful Answers
            </p>
            <h2 className="font-display mt-1 text-3xl font-semibold leading-tight text-[#1c4532] sm:text-4xl">
              Quick FAQs
            </h2>
            <p className="mt-3 text-sm leading-6 text-[#595e56]">
              Common questions on product authenticity, shipping timelines, Cash on Delivery, and bulk orders.
            </p>
            <Link
              href="/faqs"
              className="mt-5 inline-block text-sm font-medium text-[#1c4532] underline-offset-4 transition-colors hover:text-[#8c6c2d] hover:underline"
            >
              View all FAQs →
            </Link>
          </div>

          <div className="divide-y divide-[#e4dfd3] border-y border-[#e4dfd3] lg:col-span-8">
            {QUICK_FAQS.map((faq, index) => {
              const isOpen = openFaqIndex === index;
              return (
                <div key={faq.question}>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIndex(isOpen ? null : index)}
                    className="flex w-full cursor-pointer items-center justify-between gap-4 py-4 text-left text-sm font-medium text-[#1d211d] transition-colors hover:text-[#1c4532] sm:text-base"
                  >
                    <span>{faq.question}</span>
                    <span
                      className={`shrink-0 text-[#8c6c2d] transition-transform duration-200 ${
                        isOpen ? 'rotate-45' : ''
                      }`}
                      aria-hidden="true"
                    >
                      <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14M5 12h14" />
                      </svg>
                    </span>
                  </button>
                  {isOpen && (
                    <p className="pb-4 pr-8 text-sm leading-6 text-[#464b44]">
                      {faq.answer}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 8. Follow Us Links Bar */}
      <section className="mx-auto w-full max-w-6xl px-4 pb-4">
        <div className="flex flex-wrap items-end justify-between gap-4 border-t border-[#e4dfd3] pt-8">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8c6c2d]">
              @remedynationn
            </p>
            <h2 className="font-display mt-1 text-2xl font-semibold leading-tight text-[#1c4532] sm:text-3xl">
              Follow Us for Placement Tips & New Arrivals
            </h2>
          </div>
          <div className="flex items-center gap-5">
            <a
              href={INSTAGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm font-medium text-[#1c4532] underline-offset-4 transition-colors hover:text-[#8c6c2d] hover:underline"
            >
              Instagram →
            </a>
            <a
              href={FACEBOOK_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sm font-medium text-[#595e56] underline-offset-4 transition-colors hover:text-[#1c4532] hover:underline"
            >
              Facebook →
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
