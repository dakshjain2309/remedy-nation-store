import Link from 'next/link';
import { redirect } from 'next/navigation';
import HomepageSections, {
  ProductGrid,
  type CmsPreviewProduct,
  type CmsSectionMedia,
} from '@/components/cms/HomepageSections';
import {
  getVisibleFeaturedProductIds,
  getVisibleSectionMediaIds,
  parseHomepageDocument,
} from '@/lib/cms/homepage-document';
import { requireStoreAdmin } from '@/lib/admin/authorization';
import HeaderMinimal from '@/components/storefront/HeaderMinimal';
import Footer from '@/components/storefront/Footer';
import {
  DEFAULT_HOMEPAGE_FOOTER_SETTINGS,
} from '@/lib/cms/homepage-document';

type ProductRow = {
  id: string;
  name: string;
  slug: string;
  price: number;
  compare_at_price: number | null;
  is_active: boolean;
};

type ProductImageRow = {
  product_id: string;
  url: string;
  alt_text: string | null;
  position: number;
};

type MediaRow = {
  id: string;
  alt_text: string;
};

export default async function HomepageDraftPreviewContent() {
  let supabase: Awaited<ReturnType<typeof requireStoreAdmin>>;
  try {
    supabase = await requireStoreAdmin();
  } catch {
    redirect('/login?redirect=/admin/content/homepage/preview');
  }

  const { data: page, error: pageError } = await supabase
    .from('cms_pages')
    .select('id, draft_version_id')
    .eq('slug', 'homepage')
    .maybeSingle();

  if (pageError) {
    if (isMissingCmsSchema(pageError.code)) return <CmsSetupState />;
    console.error('CMS draft preview page lookup failed:', pageError.code);
    return <LoadError />;
  }
  if (!page) return <CmsSetupState missingPage />;
  if (!page.draft_version_id) return <NoDraftState />;

  const { data: version, error: versionError } = await supabase
    .from('cms_page_versions')
    .select('document')
    .eq('id', page.draft_version_id)
    .eq('page_id', page.id)
    .maybeSingle();

  if (versionError) {
    if (isMissingCmsSchema(versionError.code)) return <CmsSetupState />;
    console.error('CMS draft preview version lookup failed:', versionError.code);
    return <LoadError />;
  }

  const document = version ? parseHomepageDocument(version.document) : null;
  if (!document) return <LoadError />;

  const mediaIds = getVisibleSectionMediaIds(document);
  const featuredProductIds = getVisibleFeaturedProductIds(document);
  const hasFeaturedProductSection = document.sections.some(
    (section) => section.visible && section.type === 'featured_products'
  );
  const [productsResult, mediaReferencesResult, categoriesResult] = await Promise.all([
    supabase
      .from('products')
      .select('id, name, slug, price, compare_at_price, is_active')
      .eq('is_active', true)
      .order('name', { ascending: true }),
    mediaIds.length > 0
      ? supabase
          .from('cms_page_version_media')
          .select('media_id')
          .eq('version_id', page.draft_version_id)
      : Promise.resolve({ data: [], error: null }),
    supabase
      .from('categories')
      .select('id, name, slug, image_url, is_active')
      .eq('is_active', true)
      .order('name', { ascending: true }),
  ]);

  if (productsResult.error) {
    console.error('CMS draft preview products lookup failed:', productsResult.error.code);
    return <LoadError />;
  }
  if (mediaReferencesResult.error) {
    if (isMissingCmsSchema(mediaReferencesResult.error.code)) return <CmsSetupState />;
    console.error('CMS draft preview media references lookup failed:', mediaReferencesResult.error.code);
    return <LoadError />;
  }
  if (categoriesResult.error) {
    console.error('CMS draft preview categories lookup failed:', categoriesResult.error.code);
  }

  const products = ((productsResult.data ?? []) as ProductRow[])
    .filter(isSafeActiveProduct)
    .map((product): CmsPreviewProduct => ({
      id: product.id,
      name: product.name,
      slug: product.slug,
      price: Number(product.price),
      compare_at_price:
        product.compare_at_price == null ? null : Number(product.compare_at_price),
    }));
  const productMap = new Map(products.map((product) => [product.id, product]));

  let productImages: ProductImageRow[] = [];
  if (products.length > 0) {
    const { data: imageRows, error: imagesError } = await supabase
      .from('product_images')
      .select('product_id, url, alt_text, position')
      .in('product_id', products.map((product) => product.id))
      .order('position', { ascending: true });
    if (imagesError) {
      console.error('CMS draft preview product images lookup failed:', imagesError.code);
      return <LoadError />;
    }
    productImages = (imageRows ?? []) as ProductImageRow[];
  }

  for (const image of productImages) {
    const product = productMap.get(image.product_id);
    const safeUrl = validateProductImageUrl(image.url);
    if (product && !product.image && safeUrl) {
      product.image = { url: safeUrl, alt_text: image.alt_text ?? '' };
    }
  }

  const linkedMediaIds = new Set(
    (mediaReferencesResult.data ?? []).map(
      (reference: { media_id: string }) => reference.media_id
    )
  );
  const authorizedMediaIds = mediaIds.filter((id) => linkedMediaIds.has(id));
  let mediaRows: MediaRow[] = [];
  if (authorizedMediaIds.length > 0) {
    const { data, error } = await supabase
      .from('cms_media')
      .select('id, alt_text')
      .in('id', authorizedMediaIds);
    if (error) {
      if (isMissingCmsSchema(error.code)) return <CmsSetupState />;
      console.error('CMS draft preview media lookup failed:', error.code);
      return <LoadError />;
    }
    mediaRows = (data ?? []) as MediaRow[];
  }

  const mediaMap = new Map<string, CmsSectionMedia>(
    mediaRows.map((media) => [
      media.id,
      {
        url: `/admin/content/media/${media.id}/preview`,
        alt_text: media.alt_text,
      },
    ])
  );

  const featuredProducts = new Map(
    featuredProductIds.flatMap((id) => {
      const product = productMap.get(id);
      return product ? [[id, product] as const] : [];
    })
  );

  return (
    <>
      <HeaderMinimal
        navigation={document.header_navigation}
        themeSettings={document.theme_settings}
        usePublishedNavigation={false}
      />
      <main className="space-y-10 py-8 sm:py-10">
        <HomepageSections
          document={document}
          media={mediaMap}
          products={featuredProducts}
          categories={categoriesResult.data ?? []}
        />

        {!hasFeaturedProductSection && (
          <section aria-labelledby="all-products-heading" className="mx-auto w-full max-w-6xl border-t border-gray-100 px-4 pt-8">
            <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
              <h2 id="all-products-heading" className="text-xl font-semibold text-gray-900 sm:text-2xl">
                Shop all products
              </h2>
              <Link href="/products" className="text-sm font-medium text-gray-700 underline">
                View catalog
              </Link>
            </div>
            <ProductGrid products={products} />
          </section>
        )}
      </main>
      <Footer
        settings={document.footer_settings ?? DEFAULT_HOMEPAGE_FOOTER_SETTINGS}
        themeSettings={document.theme_settings}
        usePublishedSettings={false}
      />
    </>
  );
}

function isSafeActiveProduct(product: ProductRow): boolean {
  return (
    product.is_active === true &&
    typeof product.id === 'string' &&
    typeof product.name === 'string' &&
    product.name.length > 0 &&
    typeof product.slug === 'string' &&
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(product.slug) &&
    Number.isFinite(Number(product.price)) &&
    Number(product.price) >= 0 &&
    (product.compare_at_price == null ||
      (Number.isFinite(Number(product.compare_at_price)) &&
        Number(product.compare_at_price) >= 0))
  );
}

function validateProductImageUrl(value: string): string | null {
  if (
    typeof value !== 'string' ||
    value.length > 2048 ||
    value.includes('\\') ||
    /[\u0000-\u001f\u007f]/.test(value)
  ) {
    return null;
  }
  if (value.startsWith('/') && !value.startsWith('//')) return value;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password
      ? url.toString()
      : null;
  } catch {
    return null;
  }
}

function isMissingCmsSchema(code: string | undefined): boolean {
  return code === 'PGRST202' || code === 'PGRST205' || code === '42P01' || code === '42883';
}

function NoDraftState() {
  return (
    <PreviewState
      title="No saved draft yet"
      description="Save a draft in the Homepage Editor to preview it here. The published storefront remains unchanged."
    />
  );
}

function CmsSetupState({ missingPage = false }: { missingPage?: boolean }) {
  return (
    <PreviewState
      title="Homepage preview setup required"
      description={
        missingPage
          ? 'The homepage CMS page record is missing.'
          : 'The Website Editor database objects are not available. Apply the reviewed Website Editor foundation migration in the intended Supabase environment, then reload this page.'
      }
    />
  );
}

function LoadError() {
  return (
    <PreviewState
      title="Preview unavailable"
      description="Unable to load or validate the saved homepage draft. Please try again."
      isError
    />
  );
}

function PreviewState({
  title,
  description,
  isError = false,
}: {
  title: string;
  description: string;
  isError?: boolean;
}) {
  return (
    <main className="min-h-[50vh] bg-gray-50 px-4 py-10 sm:px-6">
      <section
        className={`mx-auto max-w-2xl rounded-xl border p-6 ${
          isError ? 'border-red-200 bg-red-50' : 'border-gray-200 bg-white'
        }`}
      >
        <p className="text-sm font-semibold uppercase tracking-wide text-amber-800">
          DRAFT PREVIEW
        </p>
        <h1 className="mt-2 text-xl font-semibold text-gray-900">{title}</h1>
        <p className="mt-2 text-sm leading-6 text-gray-600">{description}</p>
        <Link
          href="/admin/content/homepage"
          className="mt-5 inline-flex min-h-10 items-center rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700"
        >
          Back to Homepage Editor
        </Link>
      </section>
    </main>
  );
}
