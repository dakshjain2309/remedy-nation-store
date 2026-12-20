import Link from 'next/link';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import HomepageSections, {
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
import { DEFAULT_HOMEPAGE_FOOTER_SETTINGS } from '@/lib/cms/homepage-document';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';
export const metadata: Metadata = {
  title: 'Historical Homepage Preview | Remedy Nation',
  robots: { index: false, follow: false },
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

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

export default async function HistoricalHomepagePreviewPage({
  params,
}: {
  params: Promise<{ versionId: string }>;
}) {
  let supabase: Awaited<ReturnType<typeof requireStoreAdmin>>;
  try {
    supabase = await requireStoreAdmin();
  } catch {
    redirect('/login?redirect=/admin/content/homepage/history');
  }

  const { versionId } = await params;
  if (!UUID_PATTERN.test(versionId)) return <Unavailable />;

  const { data: page, error: pageError } = await supabase
    .from('cms_pages')
    .select('id, draft_version_id, published_version_id')
    .eq('slug', 'homepage')
    .maybeSingle();

  if (pageError) {
    if (isMissingCmsSchema(pageError.code)) return <CmsSetupState />;
    console.error('CMS historical preview page lookup failed:', pageError.code);
    return <Unavailable />;
  }
  if (!page) return <CmsSetupState missingPage />;

  const { data: version, error: versionError } = await supabase
    .from('cms_page_versions')
    .select('version_number, document, created_at')
    .eq('id', versionId)
    .eq('page_id', page.id)
    .maybeSingle();
  if (versionError) {
    if (isMissingCmsSchema(versionError.code)) return <CmsSetupState />;
    console.error('CMS historical preview version lookup failed:', versionError.code);
    return <Unavailable />;
  }
  if (!version) return <Unavailable />;

  const document = parseHomepageDocument(version.document);
  if (!document) return <Unavailable />;

  const mediaIds = getVisibleSectionMediaIds(document);
  const productIds = getVisibleFeaturedProductIds(document);
  const mediaReferencesPromise = mediaIds.length > 0
    ? supabase
        .from('cms_page_version_media')
        .select('media_id')
        .eq('version_id', versionId)
    : Promise.resolve({ data: [], error: null });
  const productsPromise = productIds.length > 0
    ? supabase
        .from('products')
        .select('id, name, slug, price, compare_at_price, is_active')
        .in('id', productIds)
        .eq('is_active', true)
    : Promise.resolve({ data: [], error: null });
  const [mediaReferencesResult, productsResult] = await Promise.all([
    mediaReferencesPromise,
    productsPromise,
  ]);
  const categoriesResult = await supabase
    .from('categories')
    .select('id, name, slug, image_url, is_active')
    .eq('is_active', true)
    .order('name', { ascending: true });
  if (categoriesResult.error) {
    console.error('CMS historical preview categories failed:', categoriesResult.error.code);
  }

  if (mediaReferencesResult.error) {
    if (isMissingCmsSchema(mediaReferencesResult.error.code)) return <CmsSetupState />;
    console.error('CMS historical preview media references failed:', mediaReferencesResult.error.code);
    return <Unavailable />;
  }
  if (productsResult.error) {
    console.error('CMS historical preview product lookup failed:', productsResult.error.code);
    return <Unavailable />;
  }

  const linkedMediaIds = new Set(
    (mediaReferencesResult.data ?? []).map(
      (reference: { media_id: string }) => reference.media_id
    )
  );
  const authorizedMediaIds = mediaIds.filter((id) => linkedMediaIds.has(id));
  let cmsMediaRows: MediaRow[] = [];
  if (authorizedMediaIds.length > 0) {
    const { data, error } = await supabase
      .from('cms_media')
      .select('id, alt_text')
      .in('id', authorizedMediaIds);
    if (error) {
      if (isMissingCmsSchema(error.code)) return <CmsSetupState />;
      console.error('CMS historical preview media lookup failed:', error.code);
      return <Unavailable />;
    }
    cmsMediaRows = (data ?? []) as MediaRow[];
  }

  const media = new Map<string, CmsSectionMedia>(
    cmsMediaRows.map((row) => [
      row.id,
      {
        url: `/admin/content/media/${row.id}/preview`,
        alt_text: row.alt_text,
      },
    ])
  );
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

  if (products.length > 0) {
    const { data: imageRows, error: imagesError } = await supabase
      .from('product_images')
      .select('product_id, url, alt_text, position')
      .in('product_id', products.map((product) => product.id))
      .order('position', { ascending: true });
    if (imagesError) {
      console.error('CMS historical preview product images failed:', imagesError.code);
      return <Unavailable />;
    }
    for (const image of (imageRows ?? []) as ProductImageRow[]) {
      const product = productMap.get(image.product_id);
      const safeUrl = validateProductImageUrl(image.url);
      if (product && !product.image && safeUrl) {
        product.image = { url: safeUrl, alt_text: image.alt_text ?? '' };
      }
    }
  }

  const featuredProducts = new Map(
    productIds.flatMap((id) => {
      const product = productMap.get(id);
      return product ? [[id, product] as const] : [];
    })
  );
  const isDraft = page.draft_version_id === versionId;
  const isPublished = page.published_version_id === versionId;

  return (
    <div className="min-h-screen bg-white">
      <div className="sticky top-0 z-30 border-b border-amber-200 bg-amber-50">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div>
            <p className="font-semibold tracking-wide text-amber-950">
              {isDraft ? 'DRAFT VERSION PREVIEW' : 'HISTORICAL VERSION PREVIEW'}
            </p>
            <p className="text-xs text-amber-900">
              Version {version.version_number}
              {isPublished ? ' · Currently live' : ''}
            </p>
          </div>
          <Link
            href="/admin/content/homepage/history"
            className="inline-flex min-h-10 items-center rounded-lg border border-amber-300 bg-white px-4 py-2 text-sm font-medium text-amber-950 hover:bg-amber-100"
          >
            Back to Version History
          </Link>
        </div>
      </div>
      <HeaderMinimal
        navigation={document.header_navigation}
        themeSettings={document.theme_settings}
        usePublishedNavigation={false}
      />
      <main className="space-y-6 py-8 sm:py-10">
        <p className="mx-auto w-full max-w-6xl px-4 text-sm text-gray-500">
          Saved {formatDate(version.created_at)}. This is an admin-only preview; inspecting a
          version does not publish it.
        </p>
        <HomepageSections
          document={document}
          media={media}
          products={featuredProducts}
          categories={categoriesResult.data ?? []}
        />
      </main>
      <Footer
        settings={document.footer_settings ?? DEFAULT_HOMEPAGE_FOOTER_SETTINGS}
        themeSettings={document.theme_settings}
        usePublishedSettings={false}
      />
    </div>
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

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'an unknown date'
    : new Intl.DateTimeFormat('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(date);
}

function isMissingCmsSchema(code: string | undefined): boolean {
  return code === 'PGRST202' || code === 'PGRST205' || code === '42P01' || code === '42883';
}

function CmsSetupState({ missingPage = false }: { missingPage?: boolean }) {
  return (
    <StatePage
      title="Version preview setup required"
      message={
        missingPage
          ? 'The homepage CMS page record is missing.'
          : 'CMS version preview is unavailable. Apply the reviewed Website Editor foundation migration in the intended Supabase environment.'
      }
    />
  );
}

function Unavailable() {
  return (
    <StatePage
      title="Version preview unavailable"
      message="This homepage version could not be found or validated."
    />
  );
}

function StatePage({ title, message }: { title: string; message: string }) {
  return (
    <main className="min-h-screen bg-gray-50 px-4 py-10 sm:px-6">
      <section className="mx-auto max-w-2xl rounded-xl border border-gray-200 bg-white p-6">
        <p className="text-sm font-semibold uppercase tracking-wide text-amber-800">
          ADMIN-ONLY PREVIEW
        </p>
        <h1 className="mt-2 text-xl font-semibold text-gray-900">{title}</h1>
        <p className="mt-2 text-sm leading-6 text-gray-600">{message}</p>
        <Link
          href="/admin/content/homepage/history"
          className="mt-5 inline-flex min-h-10 items-center rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-700"
        >
          Back to Version History
        </Link>
      </section>
    </main>
  );
}
