import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireStoreAdmin } from '@/lib/admin/authorization';
import {
  DEFAULT_HOMEPAGE_FOOTER_SETTINGS,
  DEFAULT_HOMEPAGE_HEADER_SETTINGS,
  DEFAULT_HOMEPAGE_THEME_SETTINGS,
  DEFAULT_INFORMATION_PAGES,
  parseHomepageDocument,
  type HomepageFooterSettings,
  type HomepageHeaderNavigation,
  type HomepageInformationPage,
  type HomepageNavigationItem,
  type HomepageSection,
  type HomepageThemeSettings,
} from '@/lib/cms/homepage-document';
import HomepageEditor from './HomepageEditor';

export const dynamic = 'force-dynamic';

type PageRow = {
  id: string;
  draft_version_id: string | null;
  published_version_id: string | null;
};

type CmsMediaRow = {
  id: string;
  alt_text: string;
  content_type: string;
  published_object_path: string | null;
};

const BASE_NAVIGATION_DESTINATIONS = [
  { href: '/', label: 'Home' },
  { href: '/products', label: 'Shop - All Products' },
  { href: '/products?featured=true', label: 'Shop - Featured Products' },
  { href: '/products?offers=true', label: 'Shop - Offers' },
  { href: '/products?sort=price_asc', label: 'Products - Price: Low to High' },
  { href: '/products?sort=price_desc', label: 'Products - Price: High to Low' },
  { href: '/products?sort=name', label: 'Products - Name' },
  { href: '/cart', label: 'Cart' },
  { href: '/account', label: 'Account' },
  { href: '/login', label: 'Sign In' },
];

export default async function HomepageEditorPage() {
  let supabase: Awaited<ReturnType<typeof requireStoreAdmin>>;
  try {
    supabase = await requireStoreAdmin();
  } catch {
    redirect('/login?redirect=/admin/content/homepage');
  }

  const { data: pageData, error: pageError } = await supabase
    .from('cms_pages')
    .select('id, draft_version_id, published_version_id')
    .eq('slug', 'homepage')
    .maybeSingle();

  if (pageError) {
    if (isMissingCmsSchema(pageError.code)) {
      return <CmsSetupState />;
    }
    return <LoadError />;
  }
  if (!pageData) return <CmsSetupState missingPage />;

  const page = pageData as PageRow;
  const sourceVersionId = page.draft_version_id ?? page.published_version_id;
  let sections: HomepageSection[] = [];
  let storedNavigation: HomepageNavigationItem[] | undefined;
  let storedThemeSettings: HomepageThemeSettings = DEFAULT_HOMEPAGE_THEME_SETTINGS;
  let storedHeaderSettings: Omit<HomepageHeaderNavigation, 'items'> = DEFAULT_HOMEPAGE_HEADER_SETTINGS;
  let storedFooterSettings: HomepageFooterSettings = DEFAULT_HOMEPAGE_FOOTER_SETTINGS;
  let storedPages: HomepageInformationPage[] = DEFAULT_INFORMATION_PAGES;
  if (sourceVersionId) {
    const { data: version, error: versionError } = await supabase
      .from('cms_page_versions')
      .select('document')
      .eq('id', sourceVersionId)
      .eq('page_id', page.id)
      .maybeSingle();

    if (versionError) {
      if (isMissingCmsSchema(versionError.code)) return <CmsSetupState />;
      return <LoadError />;
    }
    const document = version ? parseHomepageDocument(version.document) : null;
    if (!document) return <LoadError />;
    sections = document.sections;
    storedNavigation = document.header_navigation?.items;
    storedThemeSettings = document.theme_settings ?? DEFAULT_HOMEPAGE_THEME_SETTINGS;
    if (document.header_navigation) {
      const { header_navigation: header } = document;
      storedHeaderSettings = {
        logo_size: header.logo_size,
        background_color: header.background_color,
        text_color: header.text_color,
        sticky: header.sticky,
        announcement: header.announcement,
        nav_spacing: header.nav_spacing,
        search_visible: header.search_visible,
        mobile_menu_background: header.mobile_menu_background,
        mobile_menu_text: header.mobile_menu_text,
      };
    }
    storedFooterSettings = document.footer_settings ?? DEFAULT_HOMEPAGE_FOOTER_SETTINGS;
    storedPages = document.pages ?? DEFAULT_INFORMATION_PAGES;
  }

  const [productsResult, categoriesResult, mediaResult] = await Promise.all([
    supabase
      .from('products')
      .select('id, name, slug, is_active')
      .order('name', { ascending: true }),
    supabase
      .from('categories')
      .select('id, name, slug, image_url')
      .eq('is_active', true)
      .order('name', { ascending: true }),
    supabase.rpc('cms_list_media_admin'),
  ]);

  if (mediaResult.error) {
    if (isMissingCmsSchema(mediaResult.error.code)) return <CmsSetupState />;
    return <LoadError />;
  }

  const productsUnavailable = Boolean(productsResult.error);
  if (productsResult.error) {
    console.error('Homepage editor product options failed:', productsResult.error.code);
  }
  if (categoriesResult.error) {
    console.error('Homepage editor category options failed:', categoriesResult.error.code);
  }
  const categories = (categoriesResult.data ?? []) as Array<{
    id: string;
    name: string;
    slug: string;
    image_url: string | null;
  }>;
  const navigationDestinations = [
    ...BASE_NAVIGATION_DESTINATIONS,
    ...((productsResult.data ?? []) as Array<{ name: string; slug: string; is_active: boolean }>)
      .filter((product) => product.is_active && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(product.slug))
      .map((product) => ({
        href: `/product/${product.slug}`,
        label: `Product - ${product.name}`,
      })),
    ...categories
      .filter((category) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(category.slug))
      .map((category) => ({
        href: `/products?category=${category.slug}`,
        label: `Category - ${category.name}`,
      })),
    ...storedPages
      .filter((page) => page.is_published && page.body.trim().length > 0)
      .map((page) => ({ href: `/${page.slug}`, label: `Page - ${page.title}` })),
  ];
  const initialNavigation = storedNavigation ?? [
    { key: 'home', label: 'Home', href: '/', visible: true, order: 0 },
    { key: 'shop', label: 'Shop', href: '/products', visible: true, order: 1 },
    ...categories
      .filter((category) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(category.slug))
      .slice(0, 3)
      .map((category, index) => ({
        key: `category-${category.slug}`,
        label: category.name.trim().slice(0, 40) || 'Category',
        href: `/products?category=${category.slug}`,
        visible: true,
        order: index + 2,
      })),
  ];

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <Link href="/admin" className="text-sm text-gray-600 hover:underline">
        ← Back to Dashboard
      </Link>

      <div className="mt-5">
        <p className="text-sm font-medium uppercase tracking-wide text-gray-500">Website content</p>
        <h1 className="mt-1 text-2xl font-semibold text-gray-900">Homepage Editor</h1>
        <p className="mt-2 max-w-3xl text-sm text-gray-600">
          Edit structured homepage sections and save them as a draft. Saving does not change what
          visitors currently see.
        </p>
      </div>

      <div className="mt-4 rounded-lg border border-blue-100 bg-blue-50 p-3 text-sm text-blue-900">
        Publishing updates the live homepage. Save your draft first; selected draft images are
        promoted securely as part of the publishing workflow.
      </div>
      <Link
        href="/admin/content/media"
        className="mt-4 inline-flex min-h-10 items-center rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
      >
        Open CMS Media Library
      </Link>
      <Link
        href="/admin/content/homepage/history"
        className="ml-2 mt-4 inline-flex min-h-10 items-center rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
      >
        Version History
      </Link>

      <HomepageEditor
        initialSections={sections}
        initialNavigation={initialNavigation}
        initialHeaderSettings={storedHeaderSettings}
        initialThemeSettings={storedThemeSettings}
        initialFooterSettings={storedFooterSettings}
        initialPages={storedPages}
        navigationDestinations={navigationDestinations}
        categories={categories}
        initialVersionId={sourceVersionId}
        initialVersionIsDraft={Boolean(page.draft_version_id)}
        initialVersionIsPublished={Boolean(
          page.draft_version_id &&
          page.draft_version_id === page.published_version_id
        )}
        products={(productsResult.data ?? []) as Array<{ id: string; name: string; slug: string; is_active: boolean }>}
        media={((mediaResult.data ?? []) as CmsMediaRow[]).map((item) => ({
          id: item.id,
          alt_text: item.alt_text,
          content_type: item.content_type,
          is_published: Boolean(item.published_object_path),
        }))}
        productsUnavailable={productsUnavailable}
      />
    </main>
  );
}

function isMissingCmsSchema(code: string | undefined): boolean {
  return code === 'PGRST202' || code === 'PGRST205' || code === '42P01' || code === '42883';
}

function CmsSetupState({ missingPage = false }: { missingPage?: boolean }) {
  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <Link href="/admin" className="text-sm text-gray-600 hover:underline">
        ← Back to Dashboard
      </Link>
      <section className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-5 sm:p-6">
        <h1 className="text-xl font-semibold text-amber-950">Homepage Editor setup required</h1>
        <p className="mt-2 text-sm leading-6 text-amber-900">
          {missingPage
            ? 'The homepage CMS record is missing.'
            : 'The Website Editor database objects are not available.'}{' '}
          Apply the reviewed Website Editor foundation migration in the intended Supabase environment, then reload this
          page. This editor will not create or alter database objects automatically.
        </p>
      </section>
    </main>
  );
}

function LoadError() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <Link href="/admin" className="text-sm text-gray-600 hover:underline">
        ← Back to Dashboard
      </Link>
      <p role="alert" className="mt-6 rounded-lg bg-red-50 p-4 text-sm text-red-700">
        Unable to load the homepage editor data. Please try again.
      </p>
    </main>
  );
}
