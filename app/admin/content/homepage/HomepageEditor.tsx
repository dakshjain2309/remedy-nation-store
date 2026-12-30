'use client';

import { useRef, useState, useTransition } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { publishHomepageDraft, saveHomepageDraft } from './actions';
import FooterSettingsEditor from '@/components/cms/FooterSettingsEditor';
import {
  DEFAULT_HOMEPAGE_FOOTER_SETTINGS,
  DEFAULT_HOMEPAGE_HEADER_SETTINGS,
  DEFAULT_INFORMATION_PAGES,
  DEFAULT_HOMEPAGE_THEME_SETTINGS,
  type HomepageContentItem,
  type HomepageFooterSettings,
  type HomepageHeaderNavigation,
  type HomepageInformationPage,
  type HomepageSection,
  type BannerAspectRatio,
  type BannerImageFit,
  type BannerWidth,
  type HomepageThemeSettings,
} from '@/lib/cms/homepage-document';

type Section = HomepageSection;
type SectionType = HomepageSection['type'];
type SectionChanges = {
  visible?: boolean;
  heading?: string;
  description?: string;
  button_text?: string | null;
  button_href?: string | null;
  desktop_media_id?: string | null;
  mobile_media_id?: string | null;
  media_id?: string | null;
  desktop_aspect_ratio?: BannerAspectRatio;
  mobile_aspect_ratio?: BannerAspectRatio;
  image_fit?: BannerImageFit;
  image_position_x?: number;
  image_position_y?: number;
  banner_width?: BannerWidth;
  carousel_group?: string;
  background_color?: string;
  text_color?: string;
  image_position?: 'left' | 'right';
  items?: HomepageContentItem[];
  category_slugs?: string[];
  columns_desktop?: number;
  columns_tablet?: number;
  columns_mobile?: number;
  image_aspect_ratio?: BannerAspectRatio;
  product_ids?: string[];
  show_prices?: boolean;
};

type ProductOption = {
  id: string;
  name: string;
  slug: string;
  is_active: boolean;
};

type MediaOption = {
  id: string;
  alt_text: string;
  content_type: string;
  is_published: boolean;
};

type NavigationItem = {
  key: string;
  label: string;
  href: string;
  visible: boolean;
  order: number;
};

type NavigationDestination = {
  href: string;
  label: string;
};
type CategoryOption = { name: string; slug: string };

const INPUT_CLASS =
  'mt-1 w-full rounded-lg border border-[#d9d4c7] bg-white px-3 py-2.5 text-sm text-[#171916] outline-none transition-colors focus:border-[#1c4532] focus:ring-1 focus:ring-[#1c4532]';
const LABEL_CLASS = 'block text-[13px] font-medium text-[#2c312b]';
const TYPE_LABELS: Record<SectionType, string> = {
  hero: 'Hero banner',
  promotion: 'Promotion banner',
  poster: 'Promotional poster',
  text: 'Text section',
  featured_products: 'Featured products',
  announcement: 'Announcement strip',
  image_text: 'Image + text',
  trust_highlights: 'Trust / service highlights',
  testimonials: 'Testimonials',
  faq: 'FAQs',
  category_showcase: 'Category showcase',
};
const TYPE_DESCRIPTIONS: Record<SectionType, string> = {
  hero: 'Full-width headline banner with image and button',
  promotion: 'Highlight an offer, festive sale, or launch',
  poster: 'Single visual poster banner with link',
  text: 'Editorial story, Vastu guidance, or intro copy',
  featured_products: 'Showcase selected products from your catalog',
  announcement: 'Slim banner strip for shipping or promo news',
  image_text: 'Side-by-side photography and brand story',
  trust_highlights: 'Key guarantees like authentic quality & support',
  testimonials: 'Customer reviews and practitioner feedback',
  faq: 'Expandable frequently asked questions',
  category_showcase: 'Visual grid of your store categories',
};
const SECTION_TYPES: SectionType[] = [
  'hero', 'promotion', 'poster', 'text', 'featured_products',
  'announcement', 'image_text', 'trust_highlights', 'testimonials',
  'faq', 'category_showcase',
];

export default function HomepageEditor({
  initialSections,
  initialNavigation,
  initialHeaderSettings,
  initialThemeSettings,
  initialFooterSettings,
  initialPages,
  navigationDestinations,
  categories,
  initialVersionId,
  initialVersionIsDraft,
  initialVersionIsPublished,
  products,
  media,
  productsUnavailable,
}: {
  initialSections: Section[];
  initialNavigation: NavigationItem[];
  initialHeaderSettings: Omit<HomepageHeaderNavigation, 'items'>;
  initialThemeSettings: HomepageThemeSettings;
  initialFooterSettings: HomepageFooterSettings;
  initialPages: HomepageInformationPage[];
  navigationDestinations: NavigationDestination[];
  categories: CategoryOption[];
  initialVersionId: string | null;
  initialVersionIsDraft: boolean;
  initialVersionIsPublished: boolean;
  products: ProductOption[];
  media: MediaOption[];
  productsUnavailable: boolean;
}) {
  const router = useRouter();
  const [sections, setSections] = useState(initialSections);
  const [navigation, setNavigation] = useState(initialNavigation);
  const [headerSettings, setHeaderSettings] = useState(initialHeaderSettings ?? DEFAULT_HOMEPAGE_HEADER_SETTINGS);
  const [themeSettings, setThemeSettings] = useState(initialThemeSettings ?? DEFAULT_HOMEPAGE_THEME_SETTINGS);
  const [footerSettings, setFooterSettings] = useState(initialFooterSettings ?? DEFAULT_HOMEPAGE_FOOTER_SETTINGS);
  const [pages, setPages] = useState(initialPages ?? DEFAULT_INFORMATION_PAGES);
  const [activeTab, setActiveTab] = useState<'sections' | 'header' | 'theme' | 'pages' | 'footer'>('sections');
  const [expandedKeys, setExpandedKeys] = useState<string[]>(() =>
    initialSections[0]?.key ? [initialSections[0].key] : []
  );
  const [expandedPageSlugs, setExpandedPageSlugs] = useState<string[]>(() =>
    initialPages?.[0]?.slug ? [initialPages[0].slug] : []
  );
  const [showSectionPicker, setShowSectionPicker] = useState(false);
  const [confirmingPublish, setConfirmingPublish] = useState(false);
  const changeRevision = useRef(0);
  const publishingRef = useRef(false);
  const [versionId, setVersionId] = useState(initialVersionId);
  const [isDraft, setIsDraft] = useState(initialVersionIsDraft);
  const [isPublished, setIsPublished] = useState(initialVersionIsPublished);
  const [isPending, startTransition] = useTransition();
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [publishing, setPublishing] = useState(false);
  const availableNavigationDestinations = Array.from(
    new Map(
      [
        ...navigationDestinations,
        ...pages
          .filter((page) => page.is_published && page.body.trim().length > 0)
          .map((page) => ({
            href: `/${page.slug}`,
            label: `Page - ${page.title}`,
          })),
      ].map((destination) => [destination.href, destination])
    ).values()
  );

  function changeSections(nextSections: Section[]) {
    changeRevision.current += 1;
    setSections(nextSections);
    setDirty(true);
    setError('');
    setSuccess('');
  }

  function changeNavigation(nextNavigation: NavigationItem[]) {
    changeRevision.current += 1;
    setNavigation(nextNavigation.map((item, order) => ({ ...item, order })));
    setDirty(true);
    setError('');
    setSuccess('');
  }

  function changeHeaderSettings(changes: Partial<typeof headerSettings>) {
    changeRevision.current += 1;
    setHeaderSettings((current) => ({ ...current, ...changes }));
    setDirty(true);
    setError('');
    setSuccess('');
  }

  function changeFooterSettings(changes: Partial<HomepageFooterSettings>) {
    changeRevision.current += 1;
    setFooterSettings((current) => ({ ...current, ...changes }));
    setDirty(true);
    setError('');
    setSuccess('');
  }

  function changePages(nextPages: HomepageInformationPage[]) {
    changeRevision.current += 1;
    setPages(nextPages);
    setDirty(true);
    setError('');
    setSuccess('');
  }

  function changeThemeSettings(changes: Partial<HomepageThemeSettings>) {
    changeRevision.current += 1;
    setThemeSettings((current) => ({ ...current, ...changes }));
    setDirty(true);
    setError('');
    setSuccess('');
  }

  function updateNavigationItem(index: number, changes: Partial<NavigationItem>) {
    changeNavigation(navigation.map((item, itemIndex) =>
      itemIndex === index ? { ...item, ...changes } : item
    ));
  }

  function addNavigationItem() {
    if (navigation.length >= 12) return;
    const destination = availableNavigationDestinations.find(
      (option) => !navigation.some((item) => item.href === option.href)
    ) ?? availableNavigationDestinations[0];
    if (!destination) return;
    changeNavigation([
      ...navigation,
      {
        key: `navigation-${crypto.randomUUID()}`,
        label: destination.label,
        href: destination.href,
        visible: true,
        order: navigation.length,
      },
    ]);
  }

  function moveNavigationItem(index: number, offset: -1 | 1) {
    const destination = index + offset;
    if (destination < 0 || destination >= navigation.length) return;
    const next = [...navigation];
    [next[index], next[destination]] = [next[destination], next[index]];
    changeNavigation(next);
  }

  function updateSection(index: number, changes: SectionChanges) {
    changeSections(sections.map((section, sectionIndex) =>
      sectionIndex === index ? { ...section, ...changes } as Section : section
    ));
  }

  function addSection(type: SectionType) {
    const key = `${type.replaceAll('_', '-')}-${crypto.randomUUID()}`;
    const base = {
      key,
      visible: true,
      order: sections.length,
    };
    let section: Section;
    switch (type) {
      case 'hero':
        section = { ...base, type, button_text: '', button_href: '', desktop_media_id: '', mobile_media_id: '' };
        break;
      case 'promotion':
      case 'poster':
        section = {
          ...base, type, button_text: '', button_href: '', media_id: '', mobile_media_id: '',
          desktop_aspect_ratio: 'original', mobile_aspect_ratio: 'original',
          image_fit: 'contain', image_position_x: 50, image_position_y: 50,
          banner_width: 'contained',
        };
        break;
      case 'text':
        section = { ...base, type };
        break;
      case 'featured_products':
        section = {
          ...base, type, product_ids: [], columns_desktop: 4, columns_tablet: 3,
          columns_mobile: 2, image_fit: 'cover', image_aspect_ratio: '1:1',
          show_prices: true,
        };
        break;
      case 'announcement':
        section = {
          ...base, type, button_text: '', button_href: '',
          background_color: '#111827', text_color: '#ffffff',
        };
        break;
      case 'image_text':
        section = { ...base, type, media_id: '', image_position: 'left', button_text: '', button_href: '' };
        break;
      case 'trust_highlights':
      case 'testimonials':
      case 'faq':
        section = { ...base, type, items: [] };
        break;
      case 'category_showcase':
        section = {
          ...base, type, category_slugs: [], columns_desktop: 4,
          columns_tablet: 3, columns_mobile: 2,
        };
        break;
    }
    changeSections([...sections, section]);
    setExpandedKeys((prev) => [...prev, section.key]);
    setShowSectionPicker(false);
  }

  function toggleSectionExpanded(key: string) {
    setExpandedKeys((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  }

  function moveSection(index: number, offset: -1 | 1) {
    const destination = index + offset;
    if (destination < 0 || destination >= sections.length) return;
    const next = [...sections];
    [next[index], next[destination]] = [next[destination], next[index]];
    changeSections(next);
  }

  function duplicateSection(index: number) {
    if (sections.length >= 30) return;
    const source = sections[index];
    if (!source) return;
    const copy: Section = {
      ...source,
      key: `${source.type.replaceAll('_', '-')}-${crypto.randomUUID()}`,
      order: index + 1,
      ...(source.type === 'featured_products'
        ? { product_ids: [...(source.product_ids ?? [])] }
        : {}),
      ...('items' in source && source.items
        ? { items: source.items.map((item) => ({ ...item })) }
        : {}),
      ...(source.type === 'category_showcase'
        ? { category_slugs: [...source.category_slugs] }
        : {}),
    };
    const next = [...sections];
    next.splice(index + 1, 0, copy);
    changeSections(next.map((section, order) => ({ ...section, order })));
  }

  function saveDraft() {
    if (isPending) return;
    const savedRevision = changeRevision.current;
    setError('');
    setSuccess('');
    startTransition(async () => {
      try {
        const result = await saveHomepageDraft({
          schema_version: 1,
          sections,
          header_navigation: { ...headerSettings, items: navigation },
          theme_settings: themeSettings,
          footer_settings: footerSettings,
          pages,
        });
        setVersionId(result.versionId);
        setIsDraft(true);
        setIsPublished(false);
        const hasNewerChanges = changeRevision.current !== savedRevision;
        setDirty(hasNewerChanges);
        setSuccess(
          hasNewerChanges
            ? 'Draft saved. Newer editor changes remain unsaved.'
            : 'Draft saved. The published homepage has not changed.'
        );
        router.refresh();
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'Unable to save the draft.');
      }
    });
  }

  function publishDraft() {
    if (
      isPending ||
      publishingRef.current ||
      dirty ||
      !versionId ||
      !isDraft ||
      isPublished
    ) return;
    setConfirmingPublish(false);
    setError('');
    setSuccess('');
    publishingRef.current = true;
    setPublishing(true);
    startTransition(async () => {
      try {
        const result = await publishHomepageDraft(versionId);
        setIsPublished(true);
        setSuccess(
          result.alreadyPublished
            ? 'This draft is already the live homepage.'
            : 'Homepage published successfully.'
        );
        router.refresh();
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'Unable to publish the homepage draft.');
      } finally {
        publishingRef.current = false;
        setPublishing(false);
      }
    });
  }

  return (
    <div className="mt-6 space-y-6">
      {/* Top Action & Status Bar */}
      <section className="sticky top-14 z-20 rounded-xl border border-[#dfd9ca] bg-[#faf8f4]/95 p-4 backdrop-blur sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-[#464b44]">
              <span className="font-semibold text-[#1c4532]">
                {isDraft
                  ? isPublished
                    ? 'Live Draft'
                    : 'Draft Mode'
                  : versionId
                    ? 'Published Copy'
                    : 'New Homepage'}
              </span>
              <span aria-hidden="true" className="text-[#b8b09d]">·</span>
              <span className={dirty ? 'font-medium text-[#92400e]' : 'text-[#5c615a]'}>
                {dirty ? 'Unsaved changes' : 'All changes saved'}
              </span>
              <span aria-hidden="true" className="text-[#b8b09d]">·</span>
              <span className="font-mono-num text-[#5c615a]">
                {sections.length} {sections.length === 1 ? 'section' : 'sections'}
              </span>
            </div>
            <p className="mt-0.5 text-[12px] text-[#5c615a]">
              {isDraft
                ? isPublished
                  ? 'Changes stay in draft until you publish again.'
                  : 'Save your draft, preview the site, then publish when ready.'
                : versionId
                  ? 'Saving creates a fresh draft without affecting the live store.'
                  : 'Add your first section below to begin building the storefront.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {isDraft && versionId && (
              <Link
                href="/admin/content/homepage/preview"
                className="inline-flex min-h-10 items-center rounded-lg border border-[#d9d4c7] bg-white px-4 py-2 text-[13px] font-medium text-[#171916] hover:bg-[#f3efe7] whitespace-nowrap shrink-0"
              >
                Preview
              </Link>
            )}
            <button
              type="button"
              onClick={() => {
                setConfirmingPublish(false);
                saveDraft();
              }}
              disabled={isPending || publishing}
              className="min-h-10 cursor-pointer rounded-lg border border-[#1c4532] bg-white px-4 py-2 text-[13px] font-semibold text-[#1c4532] hover:bg-[#edf3ef] disabled:cursor-wait disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {isPending && !publishing ? 'Saving…' : 'Save Draft'}
            </button>
            {isDraft && versionId && !confirmingPublish && (
              <button
                type="button"
                onClick={() => setConfirmingPublish(true)}
                disabled={isPending || publishing || dirty || isPublished}
                className="min-h-10 cursor-pointer rounded-lg bg-[#1c4532] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#153526] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0"
              >
                {publishing ? 'Publishing…' : isPublished ? 'Published' : 'Publish'}
              </button>
            )}
            {isDraft && versionId && confirmingPublish && (
              <div className="flex items-center gap-2 rounded-lg border border-[#1c4532]/25 bg-[#edf3ef] px-2.5 py-1">
                <span className="text-[12px] font-medium text-[#1c4532]">Go live now?</span>
                <button
                  type="button"
                  onClick={publishDraft}
                  disabled={publishing}
                  className="min-h-8 cursor-pointer rounded-md bg-[#1c4532] px-3 text-[12px] font-semibold text-white hover:bg-[#153526]"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingPublish(false)}
                  className="min-h-8 cursor-pointer rounded-md border border-[#d9d4c7] bg-white px-2.5 text-[12px] text-[#464b44] hover:bg-[#f3efe7]"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>

        {productsUnavailable && (
          <p role="status" className="mt-3 rounded-lg border border-[#b45309]/25 bg-[#fffbeb] px-3.5 py-2 text-[12px] text-[#92400e]">
            Product choices are temporarily unavailable. Other sections can still be edited.
          </p>
        )}
        {error && (
          <p role="alert" className="mt-3 rounded-lg border border-[#b91c1c]/25 bg-[#fef2f2] px-3.5 py-2 text-[12px] font-medium text-[#b91c1c]">
            {error}
          </p>
        )}
        {success && (
          <p role="status" className="mt-3 rounded-lg border border-[#15803d]/25 bg-[#edf3ef] px-3.5 py-2 text-[12px] font-medium text-[#1c4532]">
            {success}
          </p>
        )}
      </section>

      {/* Segmented Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Homepage editor settings"
        className="flex items-center gap-1 overflow-x-auto rounded-xl border border-[#e5e1d6] bg-[#f3efe7] p-1.5"
      >
        {([
          ['sections', `Sections (${sections.length})`],
          ['header', 'Header'],
          ['theme', 'Theme'],
          ['pages', 'Pages'],
          ['footer', 'Footer'],
        ] as const).map(([tab, label]) => (
          <button
            key={tab}
            id={`homepage-tab-${tab}`}
            type="button"
            role="tab"
            aria-selected={activeTab === tab}
            aria-controls={`homepage-panel-${tab}`}
            onClick={() => setActiveTab(tab)}
            className={`min-h-9 cursor-pointer rounded-lg px-4 py-1.5 text-[13px] font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === tab
                ? 'bg-white text-[#1c4532] shadow-sm'
                : 'text-[#595e56] hover:text-[#1c4532]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      <datalist id="homepage-link-destinations">
        {availableNavigationDestinations.map((destination) => (
          <option key={destination.href} value={destination.href}>{destination.label}</option>
        ))}
      </datalist>

      {activeTab === 'theme' && <section
        id="homepage-panel-theme"
        role="tabpanel"
        aria-labelledby="homepage-tab-theme"
        className="space-y-6 rounded-xl border border-[#e5e1d6] bg-white p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="theme-settings-heading" className="text-lg font-semibold text-[#1c4532]">
              Theme &amp; Brand Colors
            </h2>
            <p className="mt-1 text-sm text-[#5c615a]">
              Customize your storefront palette, typography, and spacing with instant preview.
            </p>
          </div>
          <button
            type="button"
            onClick={() => changeThemeSettings(DEFAULT_HOMEPAGE_THEME_SETTINGS)}
            className="min-h-9 cursor-pointer rounded-lg border border-[#d9d4c7] bg-white px-3.5 py-1.5 text-[12px] font-medium text-[#464b44] hover:bg-[#f3efe7]"
          >
            Reset to defaults
          </button>
        </div>

        {/* Live Storefront Palette Preview */}
        <div
          className="rounded-xl border border-[#e5e1d6] p-5 transition-colors"
          style={{
            backgroundColor: themeSettings.background_color,
            color: themeSettings.text_color,
            borderRadius: `${themeSettings.card_border_radius}px`,
          }}
        >
          <p className="text-[11px] font-medium uppercase tracking-wider opacity-70">
            Live style preview
          </p>
          <h3
            className="mt-1 text-2xl font-semibold"
            style={{ color: themeSettings.primary_color, fontFamily: themeSettings.heading_font }}
          >
            Remedy Nation Vastu Store
          </h3>
          <p className="mt-1.5 max-w-xl text-sm" style={{ fontFamily: themeSettings.body_font }}>
            Authentic 3D Vastu remedies, copper strips, and harmonious home decor crafted for balanced spaces.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <span
              className="inline-block px-5 py-2 text-sm font-semibold"
              style={{
                backgroundColor: themeSettings.button_color,
                color: themeSettings.button_text_color,
                borderRadius: `${themeSettings.border_radius}px`,
              }}
            >
              Shop Collection
            </span>
            <span
              className="inline-block border px-5 py-2 text-sm font-medium"
              style={{
                borderColor: themeSettings.secondary_color,
                color: themeSettings.primary_color,
                borderRadius: `${themeSettings.border_radius}px`,
              }}
            >
              Learn More
            </span>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {([
            ['primary_color', 'Primary color'],
            ['secondary_color', 'Secondary color'],
            ['background_color', 'Background color'],
            ['text_color', 'Text color'],
            ['button_color', 'Button color'],
            ['button_text_color', 'Button text color'],
          ] as const).map(([field, label]) => (
            <label key={field} className={LABEL_CLASS}>
              {label}
              <span className="mt-1 flex items-center gap-3 rounded-lg border border-gray-300 p-2">
                <input
                  type="color"
                  value={themeSettings[field]}
                  onChange={(event) => changeThemeSettings({ [field]: event.target.value })}
                  className="h-9 w-12 cursor-pointer border-0 bg-transparent p-0"
                  aria-label={label}
                />
                <span className="text-sm font-normal text-gray-600">{themeSettings[field]}</span>
              </span>
            </label>
          ))}
          <SelectField
            label="Heading font"
            value={themeSettings.heading_font}
            options={['Inter', 'Arial', 'Georgia'].map((value) => ({ value, label: value }))}
            onChange={(value) => changeThemeSettings({ heading_font: value as HomepageThemeSettings['heading_font'] })}
          />
          <SelectField
            label="Body font"
            value={themeSettings.body_font}
            options={['Inter', 'Arial', 'Georgia'].map((value) => ({ value, label: value }))}
            onChange={(value) => changeThemeSettings({ body_font: value as HomepageThemeSettings['body_font'] })}
          />
          <SelectField
            label="Button border radius"
            value={String(themeSettings.border_radius)}
            options={[0, 4, 8, 12, 16, 20, 24].map((value) => ({ value: String(value), label: `${value}px` }))}
            onChange={(value) => changeThemeSettings({ border_radius: Number(value) })}
          />
          <SelectField
            label="Card border radius"
            value={String(themeSettings.card_border_radius)}
            options={[0, 4, 8, 12, 16, 20, 24].map((value) => ({ value: String(value), label: `${value}px` }))}
            onChange={(value) => changeThemeSettings({ card_border_radius: Number(value) })}
          />
          <SelectField
            label="Section spacing"
            value={String(themeSettings.section_spacing)}
            options={[16, 24, 32, 40, 48, 56, 64].map((value) => ({ value: String(value), label: `${value}px` }))}
            onChange={(value) => changeThemeSettings({ section_spacing: Number(value) })}
          />
          <SelectField
            label="Container width"
            value={String(themeSettings.container_width)}
            options={[1024, 1152, 1280, 1440].map((value) => ({ value: String(value), label: `${value}px` }))}
            onChange={(value) => changeThemeSettings({ container_width: Number(value) })}
          />
        </div>
      </section>}

      {activeTab === 'header' && <section
        id="homepage-panel-header"
        role="tabpanel"
        aria-labelledby="homepage-tab-header"
        className="space-y-5 rounded-xl border border-[#e5e1d6] bg-white p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="header-navigation-heading" className="text-lg font-semibold text-[#1c4532]">
              Header &amp; Navigation
            </h2>
            <p className="mt-1 text-sm text-[#5c615a]">
              The storefront header (desktop and mobile) displays these exact menu links, labels, order, and visibility. Include a link labeled &ldquo;Categories&rdquo; to attach the live category dropdown.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => changeHeaderSettings(DEFAULT_HOMEPAGE_HEADER_SETTINGS)}
              className="min-h-9 cursor-pointer rounded-lg border border-[#d9d4c7] bg-white px-3 py-1.5 text-[12px] font-medium text-[#464b44] hover:bg-[#f3efe7]"
            >
              Reset header style
            </button>
            <button
              type="button"
              onClick={addNavigationItem}
              disabled={navigation.length >= 12 || availableNavigationDestinations.length === 0}
              className="min-h-9 cursor-pointer rounded-lg bg-[#1c4532] px-3.5 py-1.5 text-[13px] font-semibold text-white hover:bg-[#153526] disabled:cursor-not-allowed disabled:opacity-50"
            >
              + Add menu link
            </button>
          </div>
        </div>

        {/* Live Header Preview */}
        <div className="overflow-hidden rounded-xl border border-[#e5e1d6]">
          {headerSettings.announcement.trim() && (
            <div className="bg-[#1c4532] px-4 py-1.5 text-center text-[11px] font-medium text-white">
              {headerSettings.announcement}
            </div>
          )}
          <div
            className="flex flex-wrap items-center justify-between gap-4 px-5 py-3 transition-colors"
            style={{
              backgroundColor: headerSettings.background_color,
              color: headerSettings.text_color,
            }}
          >
            <div className="flex items-center gap-2.5">
              <div
                className="flex shrink-0 items-center justify-center rounded-md border border-current/20 font-semibold text-[11px]"
                style={{
                  width: `${headerSettings.logo_size}px`,
                  height: `${headerSettings.logo_size}px`,
                }}
              >
                RN
              </div>
              <span className="text-sm font-semibold">Remedy Nation</span>
            </div>
            <div
              className="hidden flex-wrap items-center sm:flex"
              style={{ gap: `${headerSettings.nav_spacing}px` }}
            >
              {navigation.filter((item) => item.visible).slice(0, 6).map((item) => (
                <span key={item.key} className="text-[13px] font-medium opacity-90">
                  {item.label || 'Untitled'}
                </span>
              ))}
            </div>
            <div className="flex items-center gap-3 text-[12px] opacity-80">
              {headerSettings.search_visible && <span>Search</span>}
              <span>Cart</span>
            </div>
          </div>
          <p className="border-t border-[#efeae0] bg-[#faf8f4] px-4 py-1.5 text-[11px] text-[#5c615a]">
            Live header preview · {headerSettings.sticky ? 'Sticky on scroll' : 'Scrolls with page'}
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className={LABEL_CLASS}>
            Logo size: <span className="font-mono-num">{headerSettings.logo_size}px</span>
            <input
              type="range"
              min="24"
              max="80"
              value={headerSettings.logo_size}
              onChange={(event) => changeHeaderSettings({ logo_size: Number(event.target.value) })}
              className="mt-2 block w-full accent-[#1c4532]"
            />
          </label>
          <SelectField
            label="Navigation spacing"
            value={String(headerSettings.nav_spacing)}
            options={[8, 12, 16, 20, 24, 32, 40].map((value) => ({ value: String(value), label: `${value}px` }))}
            onChange={(value) => changeHeaderSettings({ nav_spacing: Number(value) })}
          />
          <ColorField label="Header background" value={headerSettings.background_color} onChange={(background_color) => changeHeaderSettings({ background_color })} />
          <ColorField label="Header text" value={headerSettings.text_color} onChange={(text_color) => changeHeaderSettings({ text_color })} />
          <ColorField label="Mobile menu background" value={headerSettings.mobile_menu_background} onChange={(mobile_menu_background) => changeHeaderSettings({ mobile_menu_background })} />
          <ColorField label="Mobile menu text" value={headerSettings.mobile_menu_text} onChange={(mobile_menu_text) => changeHeaderSettings({ mobile_menu_text })} />
          <TextField
            label="Announcement bar (optional)"
            value={headerSettings.announcement}
            maxLength={160}
            placeholder="e.g. Free shipping on orders above ₹999"
            onChange={(announcement) => changeHeaderSettings({ announcement })}
          />
          <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm text-[#2c312b]">
            <input type="checkbox" checked={headerSettings.sticky} onChange={(event) => changeHeaderSettings({ sticky: event.target.checked })} className="h-4 w-4 accent-[#1c4532]" />
            Sticky header
          </label>
          <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm text-[#2c312b]">
            <input type="checkbox" checked={headerSettings.search_visible} onChange={(event) => changeHeaderSettings({ search_visible: event.target.checked })} className="h-4 w-4 accent-[#1c4532]" />
            Show search bar
          </label>
        </div>

        <div className="border-t border-[#efeae0] pt-4">
          <h3 className="text-[14px] font-semibold text-[#171916]">
            Menu links ({navigation.length}/12)
          </h3>
          {navigation.length === 0 ? (
            <p className="mt-3 rounded-lg border border-dashed border-[#d9d4c7] bg-[#faf8f4] p-4 text-sm text-[#5c615a]">
              No navigation items are configured. The store logo remains linked to Home.
            </p>
          ) : (
            <ol className="mt-3 space-y-2.5">
              {navigation.map((item, index) => {
                const destinationExists = availableNavigationDestinations.some(
                  (option) => option.href === item.href
                );
                return (
                  <li
                    key={item.key}
                    className="grid gap-3 rounded-xl border border-[#e5e1d6] bg-[#faf8f4]/60 p-3.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end"
                  >
                    <TextField
                      label={`Link label ${index + 1}`}
                      value={item.label}
                      maxLength={40}
                      onChange={(label) => updateNavigationItem(index, { label })}
                    />
                    <label className={LABEL_CLASS}>
                      Destination
                      <select
                        value={item.href}
                        onChange={(event) => updateNavigationItem(index, { href: event.target.value })}
                        className={INPUT_CLASS}
                      >
                        {!destinationExists && (
                          <option value={item.href}>Unavailable category destination</option>
                        )}
                        {availableNavigationDestinations.map((option) => (
                          <option key={option.href} value={option.href}>{option.label}</option>
                        ))}
                      </select>
                      {!destinationExists && (
                        <span role="status" className="mt-1 block text-xs text-amber-800">
                          This category is no longer available. Choose another destination before saving.
                        </span>
                      )}
                    </label>
                    <div className="flex flex-wrap items-center gap-1.5 sm:justify-end">
                      <label className="flex min-h-10 cursor-pointer items-center gap-1.5 px-2 text-[13px] text-[#464b44]">
                        <input
                          type="checkbox"
                          checked={item.visible}
                          onChange={(event) =>
                            updateNavigationItem(index, { visible: event.target.checked })
                          }
                          className="h-4 w-4 accent-[#1c4532]"
                        />
                        Show
                      </label>
                      <button
                        type="button"
                        onClick={() => moveNavigationItem(index, -1)}
                        disabled={index === 0}
                        aria-label={`Move ${item.label} up`}
                        className="min-h-9 cursor-pointer rounded-lg border border-[#d9d4c7] bg-white px-2.5 text-sm text-[#464b44] hover:bg-[#f3efe7] disabled:opacity-40"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        onClick={() => moveNavigationItem(index, 1)}
                        disabled={index === navigation.length - 1}
                        aria-label={`Move ${item.label} down`}
                        className="min-h-9 cursor-pointer rounded-lg border border-[#d9d4c7] bg-white px-2.5 text-sm text-[#464b44] hover:bg-[#f3efe7] disabled:opacity-40"
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          changeNavigation(navigation.filter((_, itemIndex) => itemIndex !== index))
                        }
                        className="min-h-9 cursor-pointer rounded-lg border border-[#b91c1c]/25 bg-white px-3 text-[12px] font-medium text-[#b91c1c] hover:bg-[#fef2f2]"
                      >
                        Remove
                      </button>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </section>}

      {activeTab === 'footer' && (
        <section id="homepage-panel-footer" role="tabpanel" aria-labelledby="homepage-tab-footer">
          <FooterSettingsEditor
            settings={footerSettings}
            themeSettings={themeSettings}
            destinations={availableNavigationDestinations}
            onChange={(nextSettings) => changeFooterSettings(nextSettings)}
          />
        </section>
      )}

      {activeTab === 'pages' && <section
        id="homepage-panel-pages"
        role="tabpanel"
        aria-labelledby="homepage-tab-pages"
        className="space-y-4 rounded-xl border border-[#e5e1d6] bg-white p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="information-pages-heading" className="text-lg font-semibold text-[#1c4532]">
              Information Pages
            </h2>
            <p className="mt-1 text-sm text-[#5c615a]">
              Click any page to edit its title, visibility, and plain-text content (About, Contact, Shipping, Privacy, Refund, Terms).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const defaultMap = new Map(DEFAULT_INFORMATION_PAGES.map((p) => [p.slug, p]));
                changePages(
                  pages.map((page) => {
                    const words = page.body.trim() ? page.body.trim().split(/\s+/).length : 0;
                    const fallback = defaultMap.get(page.slug);
                    if (fallback && words < 10) {
                      return {
                        ...page,
                        title: page.title.trim() || fallback.title,
                        body: fallback.body,
                        is_published: true,
                      };
                    }
                    return page;
                  })
                );
              }}
              className="min-h-9 cursor-pointer rounded-lg bg-[#1c4532] px-3.5 py-1.5 text-[12px] font-semibold text-white hover:bg-[#153526]"
            >
              Fill empty pages
            </button>
            <button
              type="button"
              onClick={() => setExpandedPageSlugs(pages.map((p) => p.slug))}
              className="min-h-9 cursor-pointer rounded-lg border border-[#d9d4c7] bg-white px-3 py-1.5 text-[12px] font-medium text-[#464b44] hover:bg-[#f3efe7]"
            >
              Expand all
            </button>
            <button
              type="button"
              onClick={() => setExpandedPageSlugs([])}
              className="min-h-9 cursor-pointer rounded-lg border border-[#d9d4c7] bg-white px-3 py-1.5 text-[12px] font-medium text-[#464b44] hover:bg-[#f3efe7]"
            >
              Collapse all
            </button>
          </div>
        </div>
        <div className="space-y-2.5">
          {pages.map((page, index) => {
            const expanded = expandedPageSlugs.includes(page.slug);
            const wordCount = page.body.trim() ? page.body.trim().split(/\s+/).length : 0;
            return (
              <article
                key={page.slug}
                className={`rounded-xl border transition-colors ${
                  expanded ? 'border-[#1c4532]/35 bg-white' : 'border-[#e5e1d6] bg-[#faf8f4]/50'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <button
                    type="button"
                    aria-expanded={expanded}
                    onClick={() =>
                      setExpandedPageSlugs((prev) =>
                        prev.includes(page.slug)
                          ? prev.filter((slug) => slug !== page.slug)
                          : [...prev, page.slug]
                      )
                    }
                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
                  >
                    <div className="min-w-0">
                      <h3 className="truncate text-[14px] font-semibold text-[#171916]">
                        {page.title || page.slug}
                        <span className={`ml-2 text-[12px] font-normal ${page.is_published && page.body.trim() ? 'text-[#15803d]' : 'text-[#92400e]'}`}>
                          · {page.is_published && page.body.trim() ? 'Visible when published' : 'Hidden / empty'}
                        </span>
                      </h3>
                      <p className="font-mono-num text-[12px] text-[#5c615a]">
                        /{page.slug} · {wordCount} {wordCount === 1 ? 'word' : 'words'}
                      </p>
                    </div>
                  </button>
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/${page.slug}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-8 inline-flex items-center rounded-lg border border-[#d9d4c7] bg-white px-2.5 text-[12px] text-[#464b44] hover:bg-[#f3efe7]"
                    >
                      Open ↗
                    </Link>
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedPageSlugs((prev) =>
                          prev.includes(page.slug)
                            ? prev.filter((slug) => slug !== page.slug)
                            : [...prev, page.slug]
                        )
                      }
                      className="min-h-8 cursor-pointer rounded-lg border border-[#d9d4c7] bg-white px-3 text-[12px] font-medium text-[#1c4532] hover:bg-[#f3efe7]"
                    >
                      {expanded ? 'Collapse' : 'Edit'}
                    </button>
                  </div>
                </div>
                {expanded && (
                  <div className="grid gap-3 border-t border-[#efeae0] p-4 sm:grid-cols-2">
                    <TextField
                      label="Page title"
                      value={page.title}
                      maxLength={120}
                      onChange={(title) =>
                        changePages(
                          pages.map((item, itemIndex) =>
                            itemIndex === index ? { ...item, title } : item
                          )
                        )
                      }
                    />
                    <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2">
                      <label className="flex cursor-pointer items-center gap-2 text-sm text-[#2c312b]">
                        <input
                          type="checkbox"
                          checked={page.is_published}
                          onChange={(event) =>
                            changePages(
                              pages.map((item, itemIndex) =>
                                itemIndex === index
                                  ? { ...item, is_published: event.target.checked }
                                  : item
                              )
                            )
                          }
                          className="h-4 w-4 accent-[#1c4532]"
                        />
                        Page visible publicly when homepage version is published
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          const fallback = DEFAULT_INFORMATION_PAGES.find(
                            (item) => item.slug === page.slug
                          );
                          if (!fallback) return;
                          changePages(
                            pages.map((item, itemIndex) =>
                              itemIndex === index
                                ? {
                                    ...item,
                                    title: item.title.trim() || fallback.title,
                                    body: fallback.body,
                                    is_published: true,
                                  }
                                : item
                            )
                          );
                        }}
                        className="min-h-8 cursor-pointer rounded-lg border border-[#1c4532]/25 bg-[#edf3ef] px-3 py-1 text-[12px] font-medium text-[#1c4532] hover:bg-[#e1ebe4]"
                      >
                        Fill default content
                      </button>
                    </div>
                    <TextField
                      label="Page body (plain text)"
                      value={page.body}
                      maxLength={20000}
                      multiline
                      onChange={(body) =>
                        changePages(
                          pages.map((item, itemIndex) =>
                            itemIndex === index ? { ...item, body } : item
                          )
                        )
                      }
                    />
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>}

      {activeTab === 'sections' && <section
        id="homepage-panel-sections"
        role="tabpanel"
        aria-labelledby="homepage-tab-sections"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 id="homepage-sections-heading" className="text-lg font-semibold text-[#1c4532]">
              Homepage sections
            </h2>
            <p className="mt-0.5 text-[13px] text-[#5c615a]">
              Click any section header to expand and edit. Use arrows to reorder how sections appear on your storefront.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {sections.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => setExpandedKeys(sections.map((s) => s.key))}
                  className="min-h-9 cursor-pointer rounded-lg border border-[#d9d4c7] bg-white px-3 py-1.5 text-[12px] font-medium text-[#464b44] hover:bg-[#f3efe7] whitespace-nowrap"
                >
                  Expand all
                </button>
                <button
                  type="button"
                  onClick={() => setExpandedKeys([])}
                  className="min-h-9 cursor-pointer rounded-lg border border-[#d9d4c7] bg-white px-3 py-1.5 text-[12px] font-medium text-[#464b44] hover:bg-[#f3efe7] whitespace-nowrap"
                >
                  Collapse all
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setShowSectionPicker((v) => !v)}
              disabled={sections.length >= 30}
              className="min-h-9 cursor-pointer rounded-lg bg-[#1c4532] px-4 py-1.5 text-[13px] font-semibold text-white hover:bg-[#153526] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
            >
              {showSectionPicker ? 'Close picker' : '+ Add section'}
            </button>
          </div>
        </div>

        {/* Clean Section Picker Grid */}
        {showSectionPicker && (
          <div className="mt-4 rounded-xl border border-[#1c4532]/20 bg-[#faf8f4] p-4 sm:p-5">
            <p className="text-[13px] font-semibold text-[#1c4532]">Choose a section type to add</p>
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {SECTION_TYPES.map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => addSection(type)}
                  disabled={sections.length >= 30}
                  className="cursor-pointer rounded-lg border border-[#e5e1d6] bg-white p-3.5 text-left transition-colors hover:border-[#1c4532] hover:bg-[#edf3ef]/40 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span className="block text-[13px] font-semibold text-[#171916]">
                    {TYPE_LABELS[type]}
                  </span>
                  <span className="mt-0.5 block text-[12px] text-[#5c615a]">
                    {TYPE_DESCRIPTIONS[type]}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {sections.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-[#d9d4c7] bg-[#faf8f4] px-6 py-12 text-center">
            <h3 className="text-[15px] font-semibold text-[#1c4532]">Your homepage is empty</h3>
            <p className="mt-1 text-[13px] text-[#5c615a]">
              Add a Hero banner or Featured products section to start building your storefront.
            </p>
            <button
              type="button"
              onClick={() => setShowSectionPicker(true)}
              className="mt-4 min-h-10 cursor-pointer rounded-lg bg-[#1c4532] px-5 py-2 text-[13px] font-semibold text-white hover:bg-[#153526]"
            >
              + Add first section
            </button>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {sections.map((section, index) => {
              const isExpanded = expandedKeys.includes(section.key);
              const headingPreview =
                'heading' in section && typeof section.heading === 'string' && section.heading.trim()
                  ? section.heading.trim()
                  : '';
              return (
              <article
                key={section.key}
                className={`rounded-xl border bg-white transition-colors ${
                  isExpanded ? 'border-[#1c4532]/35' : 'border-[#e5e1d6]'
                }`}
              >
                <header className="flex flex-wrap items-center justify-between gap-3 p-3.5 sm:px-5">
                  <button
                    type="button"
                    onClick={() => toggleSectionExpanded(section.key)}
                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
                    aria-expanded={isExpanded}
                  >
                    <span className="font-mono-num flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-[#f3efe7] text-[12px] font-semibold text-[#1c4532]">
                      {index + 1}
                    </span>
                    <div className="min-w-0">
                      <h3 className="truncate text-[14px] font-semibold text-[#171916]">
                        {TYPE_LABELS[section.type]}
                        {!section.visible && (
                          <span className="ml-2 text-[12px] font-normal text-[#92400e]">· Hidden</span>
                        )}
                      </h3>
                      <p className="truncate text-[12px] text-[#5c615a]">
                        {headingPreview || TYPE_DESCRIPTIONS[section.type]}
                      </p>
                    </div>
                  </button>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <label className="flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-[12px] text-[#464b44]">
                      <input
                        type="checkbox"
                        checked={section.visible}
                        onChange={(event) => updateSection(index, { visible: event.target.checked })}
                        className="h-3.5 w-3.5 accent-[#1c4532]"
                      />
                      Visible
                    </label>
                    <button
                      type="button"
                      onClick={() => toggleSectionExpanded(section.key)}
                      className="min-h-9 cursor-pointer rounded-lg border border-[#d9d4c7] px-3 text-[12px] font-medium text-[#1c4532] hover:bg-[#f3efe7]"
                    >
                      {isExpanded ? 'Collapse' : 'Edit'}
                    </button>
                    <button
                      type="button"
                      onClick={() => duplicateSection(index)}
                      disabled={sections.length >= 30}
                      className="min-h-9 cursor-pointer rounded-lg border border-[#d9d4c7] px-2.5 text-[12px] text-[#464b44] hover:bg-[#f3efe7] disabled:opacity-40"
                    >
                      Copy
                    </button>
                    <button
                      type="button"
                      onClick={() => moveSection(index, -1)}
                      disabled={index === 0}
                      aria-label={`Move ${TYPE_LABELS[section.type]} up`}
                      className="min-h-9 cursor-pointer rounded-lg border border-[#d9d4c7] px-2.5 text-[12px] text-[#464b44] hover:bg-[#f3efe7] disabled:opacity-40"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      onClick={() => moveSection(index, 1)}
                      disabled={index === sections.length - 1}
                      aria-label={`Move ${TYPE_LABELS[section.type]} down`}
                      className="min-h-9 cursor-pointer rounded-lg border border-[#d9d4c7] px-2.5 text-[12px] text-[#464b44] hover:bg-[#f3efe7] disabled:opacity-40"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      onClick={() => changeSections(sections.filter((_, itemIndex) => itemIndex !== index))}
                      className="min-h-9 cursor-pointer rounded-lg border border-[#b91c1c]/25 px-2.5 text-[12px] font-medium text-[#b91c1c] hover:bg-[#fef2f2]"
                    >
                      Remove
                    </button>
                  </div>
                </header>

                {isExpanded && (
                <div className="grid gap-4 border-t border-[#efeae0] p-4 sm:grid-cols-2 sm:p-5">
                  {section.type !== 'promotion' && section.type !== 'poster' && (
                    <TextField
                      label="Heading"
                      value={section.heading ?? ''}
                      maxLength={300}
                      onChange={(value) => updateSection(index, { heading: value })}
                    />
                  )}

                  {section.type !== 'promotion' && section.type !== 'poster' && (
                    <TextField
                      label={section.type === 'text' ? 'Body text' : 'Description / subheading'}
                      value={section.description ?? ''}
                      maxLength={5000}
                      multiline
                      onChange={(value) => updateSection(index, { description: value })}
                    />
                  )}

                  {(section.type === 'hero' || section.type === 'image_text' || section.type === 'announcement') && (
                    <>
                      <TextField
                        label="Button text"
                        value={section.button_text ?? ''}
                        maxLength={100}
                        onChange={(value) => updateSection(index, { button_text: value })}
                      />
                      <TextField
                        label="Button destination"
                        value={section.button_href ?? ''}
                        maxLength={2048}
                        placeholder="/products or https://example.com"
                        list="homepage-link-destinations"
                        onChange={(value) => updateSection(index, { button_href: value })}
                      />
                      {section.type === 'hero' && <MediaField
                        label="Desktop image"
                        value={section.desktop_media_id ?? ''}
                        media={media}
                        onChange={(value) => updateSection(index, { desktop_media_id: value })}
                      />}
                      {section.type === 'hero' && <MediaField
                        label="Mobile image"
                        value={section.mobile_media_id ?? ''}
                        media={media}
                        onChange={(value) => updateSection(index, { mobile_media_id: value })}
                      />}
                      {section.type === 'image_text' && (
                        <>
                          <MediaField label="Section image" value={section.media_id ?? ''} media={media} onChange={(value) => updateSection(index, { media_id: value })} />
                          <SelectField label="Image placement" value={section.image_position ?? 'left'} options={[{ value: 'left', label: 'Image on left' }, { value: 'right', label: 'Image on right' }]} onChange={(value) => updateSection(index, { image_position: value as 'left' | 'right' })} />
                        </>
                      )}
                    </>
                  )}

                  {section.type === 'announcement' && (
                    <>
                      <ColorField label="Strip background" value={section.background_color ?? '#111827'} onChange={(background_color) => updateSection(index, { background_color })} />
                      <ColorField label="Strip text" value={section.text_color ?? '#ffffff'} onChange={(text_color) => updateSection(index, { text_color })} />
                    </>
                  )}

                  {(section.type === 'poster' || section.type === 'promotion') && (
                    <>
                      <MediaField
                        label="Desktop image"
                        value={section.media_id ?? ''}
                        media={media}
                        onChange={(value) => updateSection(index, { media_id: value })}
                      />
                      <MediaField
                        label="Mobile image (optional)"
                        value={section.mobile_media_id ?? ''}
                        media={media}
                        onChange={(value) => updateSection(index, { mobile_media_id: value })}
                      />
                      <p className="text-xs text-gray-500 sm:col-span-2">
                        The desktop image is required to publish a visible banner. If no mobile
                        image is selected, the desktop image is used on mobile.
                      </p>
                      <TextField
                        label="Link label"
                        value={section.button_text ?? ''}
                        maxLength={100}
                        onChange={(value) => updateSection(index, { button_text: value })}
                      />
                      <TextField
                        label="Destination URL"
                        value={section.button_href ?? ''}
                        maxLength={2048}
                        placeholder="/products or https://example.com"
                        list="homepage-link-destinations"
                        onChange={(value) => updateSection(index, { button_href: value })}
                      />
                      <SelectField
                        label="Desktop aspect ratio"
                        value={section.desktop_aspect_ratio ?? 'original'}
                        options={ASPECT_RATIO_OPTIONS}
                        onChange={(value) => updateSection(index, { desktop_aspect_ratio: value as BannerAspectRatio })}
                      />
                      <SelectField
                        label="Mobile aspect ratio"
                        value={section.mobile_aspect_ratio ?? 'original'}
                        options={ASPECT_RATIO_OPTIONS}
                        onChange={(value) => updateSection(index, { mobile_aspect_ratio: value as BannerAspectRatio })}
                      />
                      <SelectField
                        label="Image fit"
                        value={section.image_fit ?? 'contain'}
                        options={[
                          { value: 'contain', label: 'Contain (show entire image)' },
                          { value: 'cover', label: 'Cover (fill and crop)' },
                        ]}
                        onChange={(value) => updateSection(index, { image_fit: value as BannerImageFit })}
                      />
                      <SelectField
                        label="Banner width"
                        value={section.banner_width ?? 'contained'}
                        options={[
                          { value: 'contained', label: 'Contained' },
                          { value: 'full_width', label: 'Full width' },
                        ]}
                        onChange={(value) => updateSection(index, { banner_width: value as BannerWidth })}
                      />
                      <BannerPositionFields
                        horizontal={section.image_position_x ?? 50}
                        vertical={section.image_position_y ?? 50}
                        onChange={(changes) => updateSection(index, changes)}
                      />
                    </>
                  )}

                  {section.type === 'featured_products' && (
                    <>
                      <FeaturedProductsField products={products} selectedIds={section.product_ids ?? []} onChange={(productIds) => updateSection(index, { product_ids: productIds })} />
                      <SelectField label="Desktop columns" value={String(section.columns_desktop ?? 4)} options={[2, 3, 4, 5, 6].map((value) => ({ value: String(value), label: String(value) }))} onChange={(value) => updateSection(index, { columns_desktop: Number(value) })} />
                      <SelectField label="Tablet columns" value={String(section.columns_tablet ?? 3)} options={[1, 2, 3, 4].map((value) => ({ value: String(value), label: String(value) }))} onChange={(value) => updateSection(index, { columns_tablet: Number(value) })} />
                      <SelectField label="Mobile columns" value={String(section.columns_mobile ?? 2)} options={[1, 2, 3].map((value) => ({ value: String(value), label: String(value) }))} onChange={(value) => updateSection(index, { columns_mobile: Number(value) })} />
                      <SelectField label="Product image fit" value={section.image_fit ?? 'cover'} options={[{ value: 'cover', label: 'Cover' }, { value: 'contain', label: 'Contain' }]} onChange={(value) => updateSection(index, { image_fit: value as BannerImageFit })} />
                      <SelectField label="Product image ratio" value={section.image_aspect_ratio ?? '1:1'} options={ASPECT_RATIO_OPTIONS} onChange={(value) => updateSection(index, { image_aspect_ratio: value as BannerAspectRatio })} />
                      <label className="flex items-center gap-2 text-sm text-gray-700">
                        <input type="checkbox" checked={section.show_prices ?? true} onChange={(event) => updateSection(index, { show_prices: event.target.checked })} className="h-4 w-4 accent-gray-900" />
                        Show product prices
                      </label>
                    </>
                  )}

                  {(section.type === 'trust_highlights' || section.type === 'testimonials' || section.type === 'faq') && (
                    <ContentItemsField items={section.items ?? []} label={TYPE_LABELS[section.type]} onChange={(items) => updateSection(index, { items })} />
                  )}

                  {section.type === 'category_showcase' && (
                    <>
                      <CategorySelectionField categories={categories} selectedSlugs={section.category_slugs ?? []} onChange={(category_slugs) => updateSection(index, { category_slugs })} />
                      <SelectField label="Desktop columns" value={String(section.columns_desktop ?? 4)} options={[2, 3, 4, 5, 6].map((value) => ({ value: String(value), label: String(value) }))} onChange={(value) => updateSection(index, { columns_desktop: Number(value) })} />
                      <SelectField label="Tablet columns" value={String(section.columns_tablet ?? 3)} options={[1, 2, 3, 4].map((value) => ({ value: String(value), label: String(value) }))} onChange={(value) => updateSection(index, { columns_tablet: Number(value) })} />
                      <SelectField label="Mobile columns" value={String(section.columns_mobile ?? 2)} options={[1, 2, 3].map((value) => ({ value: String(value), label: String(value) }))} onChange={(value) => updateSection(index, { columns_mobile: Number(value) })} />
                    </>
                  )}

                  <TextField label="Carousel group (optional)" value={section.carousel_group ?? ''} maxLength={50} placeholder="e.g. homepage-banners (use same group for slides)" onChange={(carousel_group) => updateSection(index, { carousel_group })} />
                </div>
                )}
              </article>
              );
            })}
          </div>
        )}
      </section>}

      <div className="sticky bottom-0 z-10 -mx-4 border-t border-[#e5e1d6] bg-[#faf8f4]/95 px-4 py-3 backdrop-blur sm:hidden">
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => {
              setConfirmingPublish(false);
              saveDraft();
            }}
            disabled={isPending || publishing}
            className="min-h-11 w-full cursor-pointer rounded-lg border border-[#1c4532] bg-white px-5 py-2.5 text-sm font-semibold text-[#1c4532] hover:bg-[#edf3ef] disabled:cursor-wait disabled:opacity-60"
          >
            {isPending && !publishing ? 'Saving draft…' : 'Save Draft'}
          </button>
          {isDraft && versionId && (
            <button
              type="button"
              onClick={() => setConfirmingPublish(true)}
              disabled={isPending || publishing || dirty || isPublished}
              className="min-h-11 w-full cursor-pointer rounded-lg bg-[#1c4532] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#153526] disabled:cursor-not-allowed disabled:opacity-45"
            >
              {publishing ? 'Publishing…' : isPublished ? 'Published' : dirty ? 'Save changes first' : 'Publish Homepage'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function TextField({
  label,
  value,
  maxLength,
  placeholder,
  list,
  multiline = false,
  onChange,
}: {
  label: string;
  value: string;
  maxLength: number;
  placeholder?: string;
  list?: string;
  multiline?: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <label className={`${LABEL_CLASS} block sm:col-span-2`}>
      {label}
      {multiline ? (
        <textarea
          value={value}
          maxLength={maxLength}
          rows={4}
          onChange={(event) => onChange(event.target.value)}
          className={INPUT_CLASS}
        />
      ) : (
        <input
          value={value}
          maxLength={maxLength}
          placeholder={placeholder}
          list={list}
          onChange={(event) => onChange(event.target.value)}
          className={INPUT_CLASS}
        />
      )}
    </label>
  );
}

function MediaField({
  label,
  value,
  media,
  onChange,
}: {
  label: string;
  value: string;
  media: MediaOption[];
  onChange: (value: string) => void;
}) {
  const selectedMedia = media.find((item) => item.id === value);
  return (
    <div className="space-y-1.5">
      <label className={LABEL_CLASS}>
        <span className="flex items-center justify-between gap-2">
          <span>{label}</span>
          <Link
            href="/admin/content/media"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[11px] font-medium text-[#1c4532] hover:underline"
          >
            Upload image ↗
          </Link>
        </span>
        <select
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className={INPUT_CLASS}
        >
          <option value="">No image selected</option>
          {media.map((item) => (
            <option key={item.id} value={item.id}>
              {item.alt_text || item.id} ({item.content_type.replace('image/', '')})
              {!item.is_published ? ' — Draft' : ''}
            </option>
          ))}
        </select>
      </label>
      {selectedMedia && (
        <Image
          src={`/admin/content/media/${selectedMedia.id}/preview`}
          alt={selectedMedia.alt_text || 'Selected CMS image'}
          width={160}
          height={100}
          unoptimized
          className="h-24 w-40 rounded-lg border border-[#e5e1d6] object-cover"
        />
      )}
      {media.length === 0 && (
        <span className="block text-xs text-[#5c615a]">
          Upload images in the Media Library before selecting one.
        </span>
      )}
    </div>
  );
}

const ASPECT_RATIO_OPTIONS = [
  { value: 'original', label: 'Original (auto)' },
  { value: '3:1', label: '3:1 — panoramic' },
  { value: '16:9', label: '16:9 — widescreen' },
  { value: '4:3', label: '4:3 — landscape' },
  { value: '1:1', label: '1:1 — square' },
  { value: '4:5', label: '4:5 — portrait' },
  { value: '3:4', label: '3:4 — portrait' },
  { value: '9:16', label: '9:16 — tall portrait' },
];

function SelectField({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
}) {
  return (
    <label className={LABEL_CLASS}>
      {label}
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={INPUT_CLASS}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
    </label>
  );
}

function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className={LABEL_CLASS}>
      {label}
      <span className="mt-1 flex items-center gap-3 rounded-lg border border-gray-300 p-2">
        <input
          type="color"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="h-9 w-12 cursor-pointer border-0 bg-transparent p-0"
        />
        <span className="text-sm font-normal text-gray-600">{value}</span>
      </span>
    </label>
  );
}

function ContentItemsField({
  items,
  label,
  onChange,
}: {
  items: HomepageContentItem[];
  label: string;
  onChange: (items: HomepageContentItem[]) => void;
}) {
  return (
    <fieldset className="sm:col-span-2">
      <legend className={LABEL_CLASS}>{label} (up to 12 items)</legend>
      <div className="mt-2 space-y-3">
        {items.map((item, index) => (
          <div key={index} className="grid gap-3 rounded-lg border border-gray-200 p-3 sm:grid-cols-2">
            <TextField label="Item heading" value={item.title} maxLength={120} onChange={(title) => onChange(items.map((entry, itemIndex) => itemIndex === index ? { ...entry, title } : entry))} />
            <TextField label="Details" value={item.body} maxLength={2000} multiline onChange={(body) => onChange(items.map((entry, itemIndex) => itemIndex === index ? { ...entry, body } : entry))} />
            {label === 'Testimonials' && (
              <TextField label="Attribution (optional)" value={item.author ?? ''} maxLength={100} onChange={(author) => onChange(items.map((entry, itemIndex) => itemIndex === index ? { ...entry, author } : entry))} />
            )}
            <button type="button" onClick={() => onChange(items.filter((_, itemIndex) => itemIndex !== index))} className="min-h-9 self-end rounded border border-red-200 px-3 text-sm text-red-700 sm:justify-self-end">Remove item</button>
          </div>
        ))}
        <button type="button" disabled={items.length >= 12} onClick={() => onChange([...items, { title: '', body: '' }])} className="min-h-9 rounded border border-gray-300 px-3 text-sm disabled:opacity-40">Add item</button>
      </div>
    </fieldset>
  );
}

function CategorySelectionField({
  categories,
  selectedSlugs,
  onChange,
}: {
  categories: CategoryOption[];
  selectedSlugs: string[];
  onChange: (slugs: string[]) => void;
}) {
  const [search, setSearch] = useState('');
  const filtered = categories.filter((category) =>
    !search.trim() ||
    category.name.toLowerCase().includes(search.trim().toLowerCase()) ||
    category.slug.toLowerCase().includes(search.trim().toLowerCase())
  );
  return (
    <fieldset className="sm:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <legend className={LABEL_CLASS}>
          Categories (<span className="font-mono-num">{selectedSlugs.length}/20</span> selected)
        </legend>
        {selectedSlugs.length > 0 && (
          <button
            type="button"
            onClick={() => onChange([])}
            className="cursor-pointer text-[12px] font-medium text-[#b91c1c] hover:underline"
          >
            Clear selection
          </button>
        )}
      </div>
      {categories.length === 0 ? (
        <p className="mt-2 text-sm text-[#5c615a]">No active categories are available.</p>
      ) : (
        <div className="mt-2 space-y-2 rounded-xl border border-[#e5e1d6] bg-[#faf8f4]/50 p-3">
          {categories.length > 6 && (
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search categories…"
              className="w-full rounded-lg border border-[#d9d4c7] bg-white px-3 py-2 text-[13px] outline-none focus:border-[#1c4532]"
            />
          )}
          <div className="grid max-h-56 gap-1.5 overflow-y-auto sm:grid-cols-2">
            {filtered.map((category) => (
              <label key={category.slug} className="flex min-h-9 cursor-pointer items-center gap-2 rounded-lg px-2 text-sm text-[#2c312b] hover:bg-white">
                <input
                  type="checkbox"
                  checked={selectedSlugs.includes(category.slug)}
                  disabled={!selectedSlugs.includes(category.slug) && selectedSlugs.length >= 20}
                  onChange={(event) => onChange(event.target.checked
                    ? [...selectedSlugs, category.slug]
                    : selectedSlugs.filter((slug) => slug !== category.slug))}
                  className="h-4 w-4 accent-[#1c4532]"
                />
                <span className="truncate">{category.name}</span>
              </label>
            ))}
          </div>
        </div>
      )}
      {selectedSlugs.length > 0 && (
        <ol className="mt-3 space-y-1.5">
          {selectedSlugs.map((slug, index) => (
            <li key={slug} className="flex items-center gap-2 rounded-lg border border-[#e5e1d6] bg-white px-3 py-2 text-sm">
              <span className="min-w-0 flex-1 truncate">{index + 1}. {categories.find((category) => category.slug === slug)?.name ?? slug}</span>
              <button type="button" disabled={index === 0} onClick={() => {
                const next = [...selectedSlugs];
                [next[index - 1], next[index]] = [next[index], next[index - 1]];
                onChange(next);
              }} aria-label={`Move category ${slug} up`} className="min-h-8 cursor-pointer rounded border border-[#d9d4c7] px-2 disabled:opacity-40">↑</button>
              <button type="button" disabled={index === selectedSlugs.length - 1} onClick={() => {
                const next = [...selectedSlugs];
                [next[index], next[index + 1]] = [next[index + 1], next[index]];
                onChange(next);
              }} aria-label={`Move category ${slug} down`} className="min-h-8 cursor-pointer rounded border border-[#d9d4c7] px-2 disabled:opacity-40">↓</button>
            </li>
          ))}
        </ol>
      )}
    </fieldset>
  );
}

function BannerPositionFields({
  horizontal,
  vertical,
  onChange,
}: {
  horizontal: number;
  vertical: number;
  onChange: (changes: { image_position_x?: number; image_position_y?: number }) => void;
}) {
  return (
    <fieldset className="sm:col-span-2">
      <legend className={LABEL_CLASS}>Image focal point</legend>
      <div className="mt-2 grid gap-4 rounded-lg border border-gray-200 p-3 sm:grid-cols-2">
        <label className="block text-sm text-gray-700">
          Horizontal: {horizontal}%
          <input
            type="range"
            min="0"
            max="100"
            step="1"
            value={horizontal}
            onChange={(event) => onChange({ image_position_x: Number(event.target.value) })}
            className="mt-2 block w-full accent-gray-900"
          />
        </label>
        <label className="block text-sm text-gray-700">
          Vertical: {vertical}%
          <input
            type="range"
            min="0"
            max="100"
            step="1"
            value={vertical}
            onChange={(event) => onChange({ image_position_y: Number(event.target.value) })}
            className="mt-2 block w-full accent-gray-900"
          />
        </label>
      </div>
    </fieldset>
  );
}

function FeaturedProductsField({
  products,
  selectedIds,
  onChange,
}: {
  products: ProductOption[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
}) {
  const [search, setSearch] = useState('');
  const filteredProducts = products.filter((product) =>
    !search.trim() ||
    product.name.toLowerCase().includes(search.trim().toLowerCase()) ||
    product.slug.toLowerCase().includes(search.trim().toLowerCase())
  );

  function toggleProduct(id: string, checked: boolean) {
    if (checked) {
      if (selectedIds.length >= 20) return;
      onChange([...selectedIds, id]);
    } else {
      onChange(selectedIds.filter((selectedId) => selectedId !== id));
    }
  }

  function moveProduct(index: number, offset: -1 | 1) {
    const destination = index + offset;
    if (destination < 0 || destination >= selectedIds.length) return;
    const next = [...selectedIds];
    [next[index], next[destination]] = [next[destination], next[index]];
    onChange(next);
  }

  return (
    <fieldset className="sm:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <legend className={LABEL_CLASS}>
          Featured products (<span className="font-mono-num">{selectedIds.length}/20</span> selected)
        </legend>
        {selectedIds.length > 0 && (
          <button
            type="button"
            onClick={() => onChange([])}
            className="cursor-pointer text-[12px] font-medium text-[#b91c1c] hover:underline"
          >
            Clear selection
          </button>
        )}
      </div>
      {products.length === 0 ? (
        <p className="mt-2 text-sm text-[#5c615a]">No products are available.</p>
      ) : (
        <div className="mt-2 space-y-2 rounded-xl border border-[#e5e1d6] bg-[#faf8f4]/50 p-3">
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search products by name or slug…"
            className="w-full rounded-lg border border-[#d9d4c7] bg-white px-3 py-2 text-[13px] outline-none focus:border-[#1c4532]"
          />
          <div className="grid max-h-60 gap-1.5 overflow-y-auto sm:grid-cols-2">
            {filteredProducts.map((product) => (
              <label key={product.id} className="flex min-h-9 cursor-pointer items-center gap-2 rounded-lg px-2 text-sm text-[#2c312b] hover:bg-white">
                <input
                  type="checkbox"
                  checked={selectedIds.includes(product.id)}
                  disabled={!selectedIds.includes(product.id) && selectedIds.length >= 20}
                  onChange={(event) => toggleProduct(product.id, event.target.checked)}
                  className="h-4 w-4 accent-[#1c4532]"
                />
                <span className="min-w-0 truncate">{product.name}</span>
                {!product.is_active && (
                  <span className="shrink-0 text-xs text-amber-700">Hidden</span>
                )}
              </label>
            ))}
            {filteredProducts.length === 0 && (
              <p className="col-span-full py-3 text-center text-[12px] text-[#5c615a]">
                No products match &ldquo;{search}&rdquo;.
              </p>
            )}
          </div>
        </div>
      )}

      {selectedIds.length > 0 && (
        <ol className="mt-3 space-y-1.5">
          {selectedIds.map((id, index) => {
            const product = products.find((item) => item.id === id);
            return (
              <li key={id} className="flex items-center gap-2 rounded-lg border border-[#e5e1d6] bg-white px-3 py-2 text-sm">
                <span className="min-w-0 flex-1 truncate">
                  {index + 1}. {product?.name ?? 'Product no longer available'}
                </span>
                <button
                  type="button"
                  onClick={() => moveProduct(index, -1)}
                  disabled={index === 0}
                  className="min-h-8 cursor-pointer rounded border border-[#d9d4c7] px-2 disabled:opacity-40"
                  aria-label={`Move ${product?.name ?? 'product'} up`}
                >
                  ↑
                </button>
                <button
                  type="button"
                  onClick={() => moveProduct(index, 1)}
                  disabled={index === selectedIds.length - 1}
                  className="min-h-8 cursor-pointer rounded border border-[#d9d4c7] px-2 disabled:opacity-40"
                  aria-label={`Move ${product?.name ?? 'product'} down`}
                >
                  ↓
                </button>
                <button
                  type="button"
                  onClick={() => onChange(selectedIds.filter((selectedId) => selectedId !== id))}
                  className="min-h-8 cursor-pointer rounded border border-[#b91c1c]/25 px-2 text-[12px] text-[#b91c1c] hover:bg-[#fef2f2]"
                  aria-label={`Remove ${product?.name ?? 'product'}`}
                >
                  Remove
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </fieldset>
  );
}
