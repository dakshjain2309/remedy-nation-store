import Image from 'next/image';
import Link from 'next/link';
import AddToCartMinimal from '@/components/storefront/AddToCartMinimal';
import { formatPrice } from '@/lib/utils';
import type { Product } from '@/types';
import type { Category } from '@/types';
import type {
  BannerAspectRatio,
  HomepageDocument,
  HomepageSection,
} from '@/lib/cms/homepage-document';
import { isSafeExternalHttpsUrl } from '@/lib/cms/homepage-document';
import type { CSSProperties, ReactNode } from 'react';
import styles from './ResponsiveBanner.module.css';
import themeStyles from './HomepageTheme.module.css';
import { DEFAULT_HOMEPAGE_THEME_SETTINGS } from '@/lib/cms/homepage-document';
import HomepageCarousel from './HomepageCarousel';

export type CmsSectionMedia = {
  url: string;
  alt_text: string;
};
export type CmsCategory = Pick<Category, 'id' | 'name' | 'slug' | 'image_url' | 'is_active'>;

export type CmsPreviewProduct = {
  id: string;
  name: string;
  slug: string;
  price: number;
  compare_at_price: number | null;
  image?: {
    url: string;
    alt_text: string;
  };
  cartProduct?: Product;
};

export default function HomepageSections({
  document,
  media,
  products,
  categories = [],
}: {
  document: HomepageDocument;
  media: ReadonlyMap<string, CmsSectionMedia>;
  products: ReadonlyMap<string, CmsPreviewProduct>;
  categories?: CmsCategory[];
}) {
  const sections = document.sections
    .map((section, index) => ({ section, index }))
    .filter(({ section }) => section.visible)
    .sort((left, right) => left.section.order - right.section.order || left.index - right.index);

  const theme = document.theme_settings ?? DEFAULT_HOMEPAGE_THEME_SETTINGS;
  const pickThemeColor = (value: string | undefined, oldDefaults: string[], fallback: string) =>
    !value || oldDefaults.includes(value.toLowerCase()) ? fallback : value;
  const themeStyle = {
    '--rn-primary-color': pickThemeColor(theme.primary_color, ['#111827'], '#1c4532'),
    '--rn-background-color': pickThemeColor(theme.background_color, ['#ffffff'], '#faf8f4'),
    '--rn-text-color': pickThemeColor(theme.text_color, ['#111827', '#1f2937', '#374151'], '#1d211d'),
    '--rn-heading-font':
      !theme.heading_font || theme.heading_font === 'Inter'
        ? 'var(--font-cormorant), Georgia, serif'
        : theme.heading_font,
    '--rn-body-font':
      !theme.body_font || theme.body_font === 'Inter'
        ? 'var(--font-plus-jakarta), system-ui, sans-serif'
        : theme.body_font,
    '--rn-section-spacing': `${theme.section_spacing}px`,
    '--rn-container-width': `${theme.container_width}px`,
    '--rn-card-radius': `${theme.card_border_radius}px`,
    '--rn-button-radius': `${theme.border_radius}px`,
    '--rn-button-color': pickThemeColor(theme.button_color, ['#111827'], '#1c4532'),
    '--rn-button-text-color': pickThemeColor(theme.button_text_color, ['#ffffff'], '#faf8f4'),
  } as CSSProperties;

  const grouped: Array<{ group: string | null; sections: HomepageSection[] }> = [];
  for (const { section } of sections) {
    const previous = grouped.at(-1);
    if (section.carousel_group && previous?.group === section.carousel_group) {
      previous.sections.push(section);
    } else {
      grouped.push({ group: section.carousel_group ?? null, sections: [section] });
    }
  }

  return (
    <div className={themeStyles.content} style={themeStyle}>
      {grouped.map(({ group, sections: groupedSections }) => group && groupedSections.length > 1 ? (
        <HomepageCarousel
          key={group}
          label={group.replaceAll('-', ' ')}
          slides={groupedSections.map((section) => (
            <Section key={section.key} section={section} media={media} products={products} categories={categories} />
          ))}
        />
      ) : (
        <Section key={groupedSections[0].key} section={groupedSections[0]} media={media} products={products} categories={categories} />
      ))}
    </div>
  );
}

function Section({
  section,
  media,
  products,
  categories,
}: {
  section: HomepageSection;
  media: ReadonlyMap<string, CmsSectionMedia>;
  products: ReadonlyMap<string, CmsPreviewProduct>;
  categories: CmsCategory[];
}) {
  if (section.type === 'hero') {
    const desktopImage = section.desktop_media_id
      ? media.get(section.desktop_media_id)
      : undefined;
    const mobileImage = section.mobile_media_id
      ? media.get(section.mobile_media_id)
      : undefined;
    const fallbackImage = desktopImage ?? mobileImage;

    const tile = (
      <section className="relative isolate flex min-h-[320px] items-center overflow-hidden rounded-2xl bg-gray-900 px-6 py-12 sm:min-h-[440px] sm:px-12">
          {desktopImage && mobileImage && desktopImage.url !== mobileImage.url ? (
            <>
              <Image
                src={desktopImage.url}
                alt={desktopImage.alt_text || ''}
                fill
                unoptimized
                sizes="100vw"
                className="absolute inset-0 -z-20 hidden object-cover sm:block"
              />
              <Image
                src={mobileImage.url}
                alt={mobileImage.alt_text || ''}
                fill
                unoptimized
                sizes="100vw"
                className="absolute inset-0 -z-20 object-cover sm:hidden"
              />
            </>
          ) : fallbackImage ? (
            <Image
              src={fallbackImage.url}
              alt={fallbackImage.alt_text || ''}
              fill
              unoptimized
              sizes="100vw"
              className="absolute inset-0 -z-20 object-cover"
            />
          ) : null}
          <div className="absolute inset-0 -z-10 bg-gradient-to-r from-black/75 via-black/35 to-black/10" />
          <div className="max-w-2xl text-white">
            {section.heading && (
              <h1 className="text-3xl font-semibold leading-tight sm:text-5xl">
                {section.heading}
              </h1>
            )}
            {section.description && (
              <p className="mt-4 max-w-xl text-base leading-7 text-white/90 sm:text-lg">
                {section.description}
              </p>
            )}
            <ActionLabel label={section.button_text} />
          </div>
        </section>
    );
    return (
      <div className="mx-auto w-full max-w-6xl px-4">
        {section.button_href ? (
          <DestinationLink
            href={section.button_href}
            label={section.button_text ?? section.heading ?? 'Homepage promotion'}
            className="block rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gray-900"
          >
            {tile}
          </DestinationLink>
        ) : tile}
      </div>
    );
  }

  if (section.type === 'promotion' || section.type === 'poster') {
    const desktopImage = section.media_id ? media.get(section.media_id) : undefined;
    const mobileImage = section.mobile_media_id
      ? media.get(section.mobile_media_id)
      : undefined;
    const image = desktopImage ?? mobileImage;
    const desktopAspect = section.desktop_aspect_ratio ?? 'original';
    const mobileAspect = section.mobile_aspect_ratio ?? 'original';
    const fit = section.image_fit ?? 'contain';
    const positionX = section.image_position_x ?? 50;
    const positionY = section.image_position_y ?? 50;
    const fullWidth = section.banner_width === 'full_width';
    const bannerStyle = {
      '--banner-desktop-aspect': cssAspectRatio(desktopAspect),
      '--banner-mobile-aspect': cssAspectRatio(mobileAspect),
      '--banner-image-fit': fit,
      '--banner-image-position': `${positionX}% ${positionY}%`,
    } as CSSProperties;

    return (
      <div className={fullWidth ? 'w-full' : 'mx-auto w-full max-w-6xl px-4'}>
        <section className="overflow-hidden rounded-2xl">
          {image ? (
            <BannerImage
              desktopImage={desktopImage ?? image}
              mobileImage={mobileImage ?? desktopImage ?? image}
              desktopAspect={desktopAspect}
              mobileAspect={mobileAspect}
              style={bannerStyle}
              href={section.button_href}
              label={section.button_text ?? section.heading ?? 'Homepage promotion'}
            />
          ) : (
            <ImagePlaceholder />
          )}
        </section>
      </div>
    );
  }

  if (section.type === 'announcement') {
    const tile = (
      <section className="rounded-lg px-4 py-4 text-center" style={{ backgroundColor: section.background_color ?? '#111827', color: section.text_color ?? '#ffffff' }}>
        {section.heading && <h2 className="font-semibold">{section.heading}</h2>}
        {section.description && <p className="mt-1 whitespace-pre-line text-sm">{section.description}</p>}
        <ActionLabel label={section.button_text} />
      </section>
    );
    return (
      <div className="mx-auto w-full max-w-6xl px-4">
        {section.button_href ? (
          <DestinationLink
            href={section.button_href}
            label={section.button_text ?? section.heading ?? 'Homepage announcement'}
            className="block rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gray-900"
          >
            {tile}
          </DestinationLink>
        ) : tile}
      </div>
    );
  }

  if (section.type === 'image_text') {
    const image = section.media_id ? media.get(section.media_id) : undefined;
    const tile = (
      <section className={`grid overflow-hidden rounded-xl border border-[#e4dfd3] bg-[#f2ede3]/70 md:grid-cols-2 ${section.image_position === 'right' ? 'md:[&>img]:order-2' : ''}`}>
        {image ? (
          <Image src={image.url} alt={image.alt_text || ''} width={1200} height={900} unoptimized className="h-full min-h-56 w-full object-cover" />
        ) : <ImagePlaceholder />}
        <div className="flex flex-col justify-center p-6 sm:p-10">
          {section.heading && <h2 className="text-3xl font-semibold leading-tight">{section.heading}</h2>}
          {section.description && <p className="mt-3 whitespace-pre-line text-sm leading-7 text-[#464b44]">{section.description}</p>}
          <ActionLabel label={section.button_text} />
        </div>
      </section>
    );
    return (
      <div className="mx-auto w-full max-w-6xl px-4">
        {section.button_href ? (
          <DestinationLink
            href={section.button_href}
            label={section.button_text ?? section.heading ?? 'Homepage feature'}
            className="block rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1c4532]"
          >
            {tile}
          </DestinationLink>
        ) : tile}
      </div>
    );
  }

  if (section.type === 'text') {
    return (
      <div className="mx-auto w-full max-w-6xl px-4">
        <section className="mx-auto max-w-4xl rounded-2xl border border-[#e4dfd3] bg-[#f2ede3]/65 px-6 py-8 text-center sm:px-12 sm:py-12">
          {section.heading && (
            <h2 className="text-3xl font-semibold text-[#1c4532] sm:text-4xl">
              {section.heading}
            </h2>
          )}
          {section.description && (
            <p className="mx-auto mt-4 max-w-3xl whitespace-pre-line text-sm leading-7 text-[#464b44] sm:text-base">
              {section.description}
            </p>
          )}
        </section>
      </div>
    );
  }

  if (section.type === 'trust_highlights' || section.type === 'testimonials' || section.type === 'faq') {
    return (
      <div className="mx-auto w-full max-w-6xl px-4">
        <section>
          {section.heading && <h2 className="mb-4 text-2xl font-semibold sm:text-3xl">{section.heading}</h2>}
          {section.description && <p className="mb-4 whitespace-pre-line text-sm leading-6 text-[#595e56]">{section.description}</p>}
          {section.type === 'faq' ? (
            <div className="space-y-2">
              {section.items.map((item, index) => (
                <details key={index} className="rounded-lg border border-[#e4dfd3] bg-white/70 px-4 py-3">
                  <summary className="cursor-pointer font-medium text-[#1d211d]">{item.title}</summary>
                  <p className="mt-2 whitespace-pre-line text-sm leading-6 text-[#464b44]">{item.body}</p>
                </details>
              ))}
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {section.items.map((item, index) => (
                <article key={index} className="rounded-xl border border-[#e4dfd3] bg-white/85 p-5 shadow-xs">
                  <h3 className="text-lg font-semibold text-[#1c4532]">{item.title}</h3>
                  <p className="mt-2 whitespace-pre-line text-sm leading-6 text-[#464b44]">{item.body}</p>
                  {item.author && <p className="mt-3 text-xs font-medium text-[#b08941]">{item.author}</p>}
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    );
  }

  if (section.type === 'category_showcase') {
    const selected = section.category_slugs
      .map((slug) => categories.find((category) => category.slug === slug))
      .filter((category): category is CmsCategory => Boolean(category && category.is_active));
    const columnsStyle = {
      '--grid-mobile': section.columns_mobile ?? 2,
      '--grid-tablet': section.columns_tablet ?? 3,
      '--grid-desktop': section.columns_desktop ?? 4,
    } as CSSProperties;
    return (
      <div className="mx-auto w-full max-w-6xl px-4">
        <section>
          {section.heading && <h2 className="mb-4 text-2xl font-semibold sm:text-3xl">{section.heading}</h2>}
          {section.description && <p className="mb-4 text-sm leading-6 text-[#595e56]">{section.description}</p>}
          <div className={themeStyles.customGrid} style={columnsStyle}>
            {selected.map((category) => (
              <Link
                key={category.id}
                href={`/products?category=${encodeURIComponent(category.slug)}`}
                aria-label={`Shop ${category.name}`}
                className="overflow-hidden rounded-xl border border-[#e4dfd3] bg-white/90 shadow-xs transition-all hover:border-[#b08941]/70 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1c4532]"
              >
                {category.image_url ? (
                  <Image src={category.image_url} alt="" width={500} height={320} unoptimized className="aspect-[3/2] w-full object-cover" />
                ) : <div className="aspect-[3/2] bg-[#f2ede3]" />}
                <h3 className="p-3 text-base font-semibold text-[#1c4532]">{category.name}</h3>
              </Link>
            ))}
          </div>
        </section>
      </div>
    );
  }

  if (section.type !== 'featured_products') return null;

  const selectedProducts = section.product_ids
    .map((id) => products.get(id))
    .filter((product): product is CmsPreviewProduct => Boolean(product));

  return (
    <div className="mx-auto w-full max-w-6xl px-4">
      <section>
        {section.heading && (
          <h2 className="mb-4 text-2xl font-semibold text-[#1c4532] sm:text-3xl">
            {section.heading}
          </h2>
        )}
        {section.description && (
          <p className="mb-4 whitespace-pre-line text-sm leading-6 text-[#595e56]">
            {section.description}
          </p>
        )}
        {selectedProducts.length > 0 ? (
          <ProductGrid
            products={selectedProducts}
            columns={{ desktop: section.columns_desktop ?? 4, tablet: section.columns_tablet ?? 3, mobile: section.columns_mobile ?? 2 }}
            imageFit={section.image_fit ?? 'cover'}
            aspectRatio={section.image_aspect_ratio ?? '1:1'}
            showPrices={section.show_prices ?? true}
          />
        ) : (
          <p className="rounded-xl border border-dashed border-[#d9cfb8] px-4 py-8 text-center text-sm text-[#595e56]">
            No active products are available in this featured section.
          </p>
        )}
      </section>
    </div>
  );
}

function BannerImage({
  desktopImage,
  mobileImage,
  desktopAspect,
  mobileAspect,
  style,
  href,
  label,
}: {
  desktopImage: CmsSectionMedia;
  mobileImage: CmsSectionMedia;
  desktopAspect: BannerAspectRatio;
  mobileAspect: BannerAspectRatio;
  style: CSSProperties;
  href?: string | null;
  label: string;
}) {
  const picture = (
    <picture
      className={styles.frame}
      data-desktop-ratio={desktopAspect}
      data-mobile-ratio={mobileAspect}
      style={style}
    >
      {mobileImage.url !== desktopImage.url && (
        <source media="(max-width: 767px)" srcSet={mobileImage.url} />
      )}
      <img
        src={desktopImage.url}
        alt={desktopImage.alt_text || 'Promotional banner'}
      />
    </picture>
  );

  const banner = <div className="relative">{picture}</div>;
  return href ? (
    <DestinationLink
      href={href}
      label={label}
      className="block cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gray-900"
    >
      {banner}
    </DestinationLink>
  ) : banner;
}

function cssAspectRatio(aspect: BannerAspectRatio): string {
  if (aspect === 'original') return 'auto';
  return aspect.replace(':', ' / ');
}

export function ProductGrid({
  products,
  columns = { desktop: 4, tablet: 3, mobile: 2 },
  imageFit = 'cover',
  aspectRatio = '1:1',
  showPrices = true,
}: {
  products: CmsPreviewProduct[];
  columns?: { desktop: number; tablet: number; mobile: number };
  imageFit?: 'cover' | 'contain';
  aspectRatio?: BannerAspectRatio;
  showPrices?: boolean;
}) {
  if (products.length === 0) {
    return <p className="py-12 text-center text-sm text-gray-500">No products available.</p>;
  }

  const gridStyle = {
    '--grid-mobile': columns.mobile,
    '--grid-tablet': columns.tablet,
    '--grid-desktop': columns.desktop,
    '--product-image-fit': imageFit,
    '--product-image-ratio': cssAspectRatio(aspectRatio) === 'auto' ? '1 / 1' : cssAspectRatio(aspectRatio),
  } as CSSProperties;

  return (
    <div className={themeStyles.customGrid} style={gridStyle}>
      {products.map((product) => (
        <article key={product.id} className="group min-w-0">
          <Link href={`/product/${encodeURIComponent(product.slug)}`} className="block">
            <div className={themeStyles.productImage}>
              {product.image ? (
                <Image
                  src={product.image.url}
                  alt={product.image.alt_text || product.name}
                  width={480}
                  height={480}
                  unoptimized
                  className="h-full w-full transition-transform duration-300 group-hover:scale-105"
                />
              ) : (
                <ImagePlaceholder />
              )}
            </div>
            <h3 className="truncate text-sm font-medium text-[#1d211d] group-hover:text-[#1c4532]">
              {product.name}
            </h3>
            {showPrices && <div className="mt-1 flex flex-wrap items-center gap-2">
              <span className="font-mono-num text-sm font-semibold text-[#1c4532]">
                {formatPrice(product.price)}
              </span>
              {product.compare_at_price !== null && (
                <span className="font-mono-num text-xs text-[#7c7f77] line-through">
                  {formatPrice(product.compare_at_price)}
                </span>
              )}
            </div>}
          </Link>
          {product.cartProduct && (
            <div className="mt-2 flex justify-end">
              <AddToCartMinimal product={product.cartProduct} />
            </div>
          )}
        </article>
      ))}
    </div>
  );
}

function ActionLabel({ label }: { label?: string | null }) {
  if (!label) return null;
  return (
    <span
      className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-white px-5 py-2.5 text-sm font-semibold text-gray-900"
      style={{
        backgroundColor: 'var(--rn-button-color)',
        color: 'var(--rn-button-text-color)',
        borderRadius: 'var(--rn-button-radius)',
      }}
    >
      {label}
    </span>
  );
}

function DestinationLink({
  href,
  label,
  className,
  children,
}: {
  href: string;
  label: string;
  className: string;
  children: ReactNode;
}) {
  if (isSafeExternalHttpsUrl(href)) {
    return (
      <a href={href} aria-label={label} target="_blank" rel="noopener noreferrer" className={className}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} aria-label={label} className={className}>
      {children}
    </Link>
  );
}

function ImagePlaceholder() {
  return (
    <div className="flex h-full min-h-40 w-full items-center justify-center bg-gradient-to-br from-[#f2ede3] to-[#e4dfd3] text-sm text-[#7c7f77]">
      Image unavailable
    </div>
  );
}
