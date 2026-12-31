'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useCartStore } from '@/lib/store/cart';
import { useCatalog } from '@/lib/store/use-catalog';
import { formatPrice } from '@/lib/utils';
import {
  isSafeNavigationDestination,
  parseHomepageDocument,
  type HomepageHeaderNavigation,
  type HomepageNavigationItem,
  type HomepageThemeSettings,
} from '@/lib/cms/homepage-document';
import { useLocalCmsStore } from '@/lib/store/local-cms';

const DEFAULT_OFFER_TEXT =
  'Free Pan-India Delivery on Orders Above ₹999 · COD Available · Authentic Vastu Remedies';

export default function HeaderMinimal({
  navigation,
  themeSettings,
  usePublishedNavigation = true,
}: {
  navigation?: HomepageHeaderNavigation;
  themeSettings?: HomepageThemeSettings;
  usePublishedNavigation?: boolean;
}) {
  const [mounted, setMounted] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const [offerDismissed, setOfferDismissed] = useState(false);
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [publishedNavigation, setPublishedNavigation] =
    useState<HomepageHeaderNavigation | null>(null);
  const [publishedTheme, setPublishedTheme] = useState<HomepageThemeSettings | null>(null);

  const categoriesRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);
  const mobileSearchRef = useRef<HTMLDivElement>(null);
  const mobileSearchInputRef = useRef<HTMLInputElement>(null);

  const itemCount = useCartStore((state) => state.getItemCount());
  const { products, categories } = useCatalog();
  const localHasCustomHeader = useLocalCmsStore((state) => state.hasCustomHeader);
  const localHeaderSettings = useLocalCmsStore((state) => state.headerSettings);
  const localHasCustomTheme = useLocalCmsStore((state) => state.hasCustomTheme);
  const localThemeSettings = useLocalCmsStore((state) => state.themeSettings);

  useEffect(() => {
    const timer = window.setTimeout(() => setMounted(true), 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!usePublishedNavigation || navigation) return;
    const controller = new AbortController();
    fetch('/api/cms/homepage', { signal: controller.signal, cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) return null;
        return (await response.json()) as { document?: unknown };
      })
      .then((response) => {
        if (!response) return;
        const document = parseHomepageDocument(response.document);
        setPublishedNavigation(document?.header_navigation ?? null);
        setPublishedTheme(document?.theme_settings ?? null);
      })
      .catch((cause: unknown) => {
        if (cause instanceof Error && cause.name !== 'AbortError') {
          console.error('Published header navigation could not be loaded');
        }
      });
    return () => controller.abort();
  }, [navigation, usePublishedNavigation]);

  // Close Categories & Smart Search dropdowns on outside click or Escape
  useEffect(() => {
    function handlePointerDown(event: MouseEvent) {
      const target = event.target as Node;
      if (categoriesRef.current && !categoriesRef.current.contains(target)) {
        setCategoriesOpen(false);
      }
      if (searchRef.current && !searchRef.current.contains(target)) {
        setSearchOpen(false);
      }
      if (mobileSearchRef.current && !mobileSearchRef.current.contains(target)) {
        setMobileSearchOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setCategoriesOpen(false);
        setSearchOpen(false);
        setMobileSearchOpen(false);
      }
    }
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const configuredNavigation =
    navigation ??
    (mounted && usePublishedNavigation && localHasCustomHeader ? localHeaderSettings : null) ??
    publishedNavigation;
  const configuredTheme =
    themeSettings ??
    (mounted && usePublishedNavigation && localHasCustomTheme ? localThemeSettings : null) ??
    publishedTheme;
  const rawHeaderBg = configuredNavigation?.background_color;
  const headerBg =
    !rawHeaderBg || rawHeaderBg.toLowerCase() === '#ffffff'
      ? 'rgba(250, 248, 244, 0.95)'
      : rawHeaderBg;
  const rawHeaderText = configuredNavigation?.text_color;
  const headerText =
    !rawHeaderText || rawHeaderText.toLowerCase() === '#111827'
      ? '#1d211d'
      : rawHeaderText;
  const headerStyle = {
    backgroundColor: headerBg,
    color: headerText,
  };
  const logoSize = configuredNavigation?.logo_size ?? 36;
  const headerFont =
    !configuredTheme?.body_font || configuredTheme.body_font === 'Inter'
      ? 'var(--font-plus-jakarta), system-ui, sans-serif'
      : configuredTheme.body_font;
  const brandColor =
    !configuredTheme?.primary_color || configuredTheme.primary_color.toLowerCase() === '#111827'
      ? '#1c4532'
      : configuredTheme.primary_color;
  const mobileMenuBg =
    !configuredNavigation?.mobile_menu_background ||
    configuredNavigation.mobile_menu_background.toLowerCase() === '#ffffff'
      ? '#faf8f4'
      : configuredNavigation.mobile_menu_background;
  const mobileMenuText =
    !configuredNavigation?.mobile_menu_text ||
    configuredNavigation.mobile_menu_text.toLowerCase() === '#111827'
      ? '#1d211d'
      : configuredNavigation.mobile_menu_text;
  const navigationItems: HomepageNavigationItem[] = (configuredNavigation?.items ?? []).filter(
    (item) => item.visible && isSafeNavigationDestination(item.href)
  );

  const customAnnouncement = configuredNavigation?.announcement?.trim() || '';
  const offerText = customAnnouncement || DEFAULT_OFFER_TEXT;

  const activeCategories = useMemo(
    () => categories.filter((cat) => cat.is_active !== false),
    [categories]
  );

  const trimmedQuery = searchQuery.trim().toLowerCase();
  const searchMatches = useMemo(() => {
    if (!trimmedQuery) return [];
    return products
      .filter((product) => product.is_active)
      .filter((product) => {
        const haystack = [product.name, product.sku ?? '', product.description ?? '']
          .join(' ')
          .toLowerCase();
        return haystack.includes(trimmedQuery);
      })
      .slice(0, 6);
  }, [products, trimmedQuery]);

  const showSearchDropdown = searchOpen && trimmedQuery.length > 0;

  return (
    <>
      {/* Top Offer Bar */}
      {!offerDismissed && (
        <div
          className="relative bg-[#1c4532] px-10 py-2 text-center text-xs font-medium tracking-wide text-[#faf8f4] sm:text-[13px]"
          role="region"
          aria-label="Store offer"
        >
          <Link
            href="/products?filter=offers"
            className="transition-colors hover:text-[#e8cf9b] hover:underline"
          >
            {offerText}
          </Link>
          <button
            type="button"
            onClick={() => setOfferDismissed(true)}
            aria-label="Dismiss offer bar"
            className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer rounded p-1 text-[#faf8f4]/80 hover:bg-white/10 hover:text-white"
          >
            <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      )}

      <header
        className={`${configuredNavigation?.sticky ?? true ? 'sticky' : 'relative'} top-0 z-50 border-b border-[#e4dfd3] backdrop-blur-md`}
        style={{ ...headerStyle, fontFamily: headerFont }}
      >
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-4 sm:gap-4">
          {/* Mobile menu button */}
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            className="-ml-2 p-2 md:hidden"
            aria-label="Open menu"
            aria-expanded={menuOpen}
            aria-controls={menuOpen ? 'storefront-mobile-navigation' : undefined}
          >
            <svg className="h-6 w-6 text-gray-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>

          <Link href="/" className="flex shrink-0 items-center gap-2">
            {!logoFailed && (
              <Image
                src="/assets/aistudio/logo_New_RN_47b05d87.jpg"
                alt="Remedy Nation"
                width={logoSize}
                height={logoSize}
                onError={() => setLogoFailed(true)}
                style={{ width: logoSize, height: logoSize }}
                className="shrink-0 object-contain"
              />
            )}
            <span className="font-display text-xl font-semibold tracking-wide sm:text-[22px]">
              <span style={{ color: brandColor }}>
                Remedy Nation
              </span>
            </span>
          </Link>

          {/* Desktop Navigation: driven directly by Header & Navigation settings when configured */}
          <nav
            aria-label="Main navigation"
            className="ml-4 hidden min-w-0 flex-1 items-center md:flex lg:ml-6"
            style={{ gap: configuredNavigation?.nav_spacing ?? 20 }}
          >
            {configuredNavigation ? (
              (() => {
                const hasExplicitCategoriesItem = navigationItems.some((entry) =>
                  /^categories$/i.test(entry.label.trim())
                );
                return navigationItems.map((item) => {
                  const trimmedLabel = item.label.trim();
                  const isCategoriesMenu =
                    /^categories$/i.test(trimmedLabel) ||
                    (!hasExplicitCategoriesItem &&
                      (item.href === '/products' || /^shop$/i.test(trimmedLabel)));
                  if (isCategoriesMenu) {
                    return (
                      <div key={item.key} ref={categoriesRef} className="relative shrink-0">
                        <button
                          type="button"
                          onClick={() => setCategoriesOpen((open) => !open)}
                          aria-expanded={categoriesOpen}
                          aria-haspopup="menu"
                          className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap text-sm font-medium transition-colors hover:text-[#b08941]"
                          style={{ color: headerText }}
                        >
                          {/^categories$/i.test(trimmedLabel) ? item.label : 'Categories'}
                          <svg
                            className={`h-3.5 w-3.5 transition-transform ${categoriesOpen ? 'rotate-180' : ''}`}
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 24 24"
                          aria-hidden="true"
                        >
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                        </svg>
                      </button>

                      {categoriesOpen && (
                        <div
                          role="menu"
                          className="absolute left-0 top-full z-50 mt-2 w-60 overflow-hidden rounded-xl border border-[#e4dfd3] bg-[#faf8f4] py-1.5 shadow-lg"
                        >
                          <Link
                            href="/products"
                            role="menuitem"
                            onClick={() => setCategoriesOpen(false)}
                            className="block px-4 py-2 text-sm font-medium text-[#1d211d] hover:bg-[#f2ede3]"
                          >
                            All Products
                          </Link>
                          <Link
                            href="/products?filter=featured"
                            role="menuitem"
                            onClick={() => setCategoriesOpen(false)}
                            className="block px-4 py-2 text-sm text-[#464b44] hover:bg-[#f2ede3]"
                          >
                            Featured Remedies
                          </Link>
                          <Link
                            href="/products?filter=offers"
                            role="menuitem"
                            onClick={() => setCategoriesOpen(false)}
                            className="block px-4 py-2 text-sm font-medium text-[#1c4532] hover:bg-[#edf3ef]"
                          >
                            Offers &amp; Deals
                          </Link>

                          {activeCategories.length > 0 && (
                            <>
                              <div className="my-1.5 border-t border-[#e4dfd3]" />
                              <div className="max-h-64 overflow-y-auto">
                                {activeCategories.map((cat) => (
                                  <Link
                                    key={cat.id}
                                    href={`/products?category=${encodeURIComponent(cat.slug)}`}
                                    role="menuitem"
                                    onClick={() => setCategoriesOpen(false)}
                                    className="block px-4 py-2 text-sm text-[#464b44] hover:bg-[#f2ede3] hover:text-[#1d211d]"
                                  >
                                    {cat.name}
                                  </Link>
                                ))}
                              </div>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  );
                }

                return (
                  <Link
                    key={item.key}
                    href={item.href}
                    className="shrink-0 whitespace-nowrap text-sm font-medium transition-colors hover:text-[#b08941]"
                    style={{ color: headerText }}
                  >
                    {item.label}
                  </Link>
                );
                });
              })()
            ) : (
              <>
                <Link
                  href="/"
                  className="shrink-0 whitespace-nowrap text-sm font-medium transition-colors hover:text-[#b08941]"
                  style={{ color: headerText }}
                >
                  Home
                </Link>

                {/* Default Categories Dropdown when Header & Navigation is not yet customized */}
                <div ref={categoriesRef} className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => setCategoriesOpen((open) => !open)}
                    aria-expanded={categoriesOpen}
                    aria-haspopup="menu"
                    className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap text-sm font-medium transition-colors hover:text-[#b08941]"
                    style={{ color: headerText }}
                  >
                    Categories
                    <svg
                      className={`h-3.5 w-3.5 transition-transform ${categoriesOpen ? 'rotate-180' : ''}`}
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>

                  {categoriesOpen && (
                    <div
                      role="menu"
                      className="absolute left-0 top-full z-50 mt-2 w-60 overflow-hidden rounded-xl border border-[#e4dfd3] bg-[#faf8f4] py-1.5 shadow-lg"
                    >
                      <Link
                        href="/products"
                        role="menuitem"
                        onClick={() => setCategoriesOpen(false)}
                        className="block px-4 py-2 text-sm font-medium text-[#1d211d] hover:bg-[#f2ede3]"
                      >
                        All Products
                      </Link>
                      <Link
                        href="/products?filter=featured"
                        role="menuitem"
                        onClick={() => setCategoriesOpen(false)}
                        className="block px-4 py-2 text-sm text-[#464b44] hover:bg-[#f2ede3]"
                      >
                        Featured Remedies
                      </Link>
                      <Link
                        href="/products?filter=offers"
                        role="menuitem"
                        onClick={() => setCategoriesOpen(false)}
                        className="block px-4 py-2 text-sm font-medium text-[#1c4532] hover:bg-[#edf3ef]"
                      >
                        Offers &amp; Deals
                      </Link>

                      {activeCategories.length > 0 && (
                        <>
                          <div className="my-1.5 border-t border-[#e4dfd3]" />
                          <div className="max-h-64 overflow-y-auto">
                            {activeCategories.map((cat) => (
                              <Link
                                key={cat.id}
                                href={`/products?category=${encodeURIComponent(cat.slug)}`}
                                role="menuitem"
                                onClick={() => setCategoriesOpen(false)}
                                className="block px-4 py-2 text-sm text-[#464b44] hover:bg-[#f2ede3] hover:text-[#1d211d]"
                              >
                                {cat.name}
                              </Link>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>

                <Link
                  href="/contact"
                  className="shrink-0 whitespace-nowrap text-sm font-medium transition-colors hover:text-[#b08941]"
                  style={{ color: headerText }}
                >
                  Contact Us
                </Link>
              </>
            )}
          </nav>

          {/* Upgraded Existing Smart Search Bar (desktop/tablet) */}
          {configuredNavigation?.search_visible !== false && (
            <div ref={searchRef} className="relative hidden min-w-0 sm:block">
              <form
                action="/products"
                role="search"
                onSubmit={() => setSearchOpen(false)}
                className="flex min-w-0 items-center"
              >
                <label className="sr-only" htmlFor="header-product-search">
                  Search products
                </label>
                <div className="relative flex items-center">
                  <input
                    id="header-product-search"
                    type="search"
                    name="search"
                    value={searchQuery}
                    autoComplete="off"
                    onFocus={() => setSearchOpen(true)}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setSearchOpen(true);
                    }}
                    placeholder="Search remedies…"
                    className="h-9 w-28 rounded-lg border border-[#e4dfd3] bg-[#f2ede3]/75 pl-3 pr-9 text-sm text-[#1d211d] placeholder:text-[#6f736b] focus:border-[#1c4532] focus:bg-white focus:outline-none sm:w-48 lg:w-64"
                  />
                  <button
                    type="submit"
                    aria-label="Search products"
                    className="absolute right-1 cursor-pointer rounded-md p-1.5 text-[#595e56] hover:bg-[#e4dfd3]/60 hover:text-[#1c4532]"
                  >
                    <svg aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <circle cx="11" cy="11" r="7" strokeWidth="1.75" />
                      <path d="m16 16 4 4" strokeWidth="1.75" />
                    </svg>
                  </button>
                </div>
              </form>

              {showSearchDropdown && (
                <div
                  role="listbox"
                  aria-label="Search suggestions"
                  className="absolute right-0 top-full z-50 mt-2 w-72 overflow-hidden rounded-xl border border-[#e4dfd3] bg-[#faf8f4] shadow-xl sm:w-80"
                >
                  {searchMatches.length === 0 ? (
                    <p className="px-4 py-5 text-center text-sm text-[#595e56]">
                      No products found for &ldquo;{searchQuery.trim()}&rdquo;
                    </p>
                  ) : (
                    <>
                      <ul className="max-h-80 divide-y divide-[#e4dfd3] overflow-y-auto">
                        {searchMatches.map((product) => {
                          const thumb = product.images?.[0]?.url;
                          return (
                            <li key={product.id}>
                              <Link
                                href={`/product/${encodeURIComponent(product.slug)}`}
                                onClick={() => {
                                  setSearchOpen(false);
                                  setSearchQuery('');
                                }}
                                className="flex items-center gap-3 px-3.5 py-2.5 hover:bg-[#f2ede3]"
                              >
                                <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-[#e4dfd3] bg-[#f2ede3]">
                                  {thumb ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                      src={thumb}
                                      alt={product.name}
                                      className="h-full w-full object-cover"
                                    />
                                  ) : (
                                    <div className="flex h-full w-full items-center justify-center text-[10px] text-[#7c7f77]">
                                      RN
                                    </div>
                                  )}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <p className="truncate text-sm font-medium text-[#1d211d]">
                                    {product.name}
                                  </p>
                                  <p className="font-mono-num mt-0.5 text-xs font-semibold text-[#1c4532]">
                                    {formatPrice(product.price)}
                                  </p>
                                </div>
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                      <Link
                        href={`/products?search=${encodeURIComponent(searchQuery.trim())}`}
                        onClick={() => setSearchOpen(false)}
                        className="block border-t border-[#e4dfd3] bg-[#f2ede3] px-4 py-2.5 text-center text-xs font-semibold text-[#1c4532] hover:bg-[#edf3ef]"
                      >
                        View all results for &ldquo;{searchQuery.trim()}&rdquo;
                      </Link>
                    </>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Right side */}
          <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
            {configuredNavigation?.search_visible !== false && (
              <button
                type="button"
                onClick={() => {
                  setMobileSearchOpen((open) => {
                    const next = !open;
                    if (next) {
                      window.requestAnimationFrame(() => mobileSearchInputRef.current?.focus());
                    }
                    return next;
                  });
                }}
                aria-label="Search products"
                aria-expanded={mobileSearchOpen}
                className="cursor-pointer rounded-full p-2 transition-colors hover:bg-[#f2ede3] sm:hidden"
              >
                <svg className="h-5 w-5 text-[#1d211d]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <circle cx="11" cy="11" r="7" strokeWidth="1.65" />
                  <path d="m16 16 4 4" strokeWidth="1.65" strokeLinecap="round" />
                </svg>
              </button>
            )}

            <Link
              href="/account"
              className="hidden rounded-full p-2 transition-colors hover:bg-[#f2ede3] sm:flex"
              aria-label="Account"
            >
              <svg className="h-6 w-6 text-[#1d211d]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.5}
                  d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
                />
              </svg>
            </Link>

            <Link
              href="/cart"
              className="relative rounded-full p-2 transition-colors hover:bg-[#f2ede3]"
              aria-label="Cart"
            >
              <svg className="h-6 w-6 text-[#1d211d]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.5}
                  d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z"
                />
              </svg>
              {mounted && itemCount > 0 && (
                <span className="font-mono-num absolute -right-0.5 -top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#1c4532] text-xs font-semibold text-[#faf8f4]">
                  {itemCount > 9 ? '9+' : itemCount}
                </span>
              )}
            </Link>
          </div>
        </div>

        {/* Mobile expandable search panel */}
        {configuredNavigation?.search_visible !== false && mobileSearchOpen && (
          <div
            ref={mobileSearchRef}
            className="border-t border-[#e4dfd3] bg-[#faf8f4] px-4 py-3 sm:hidden"
          >
            <form
              action="/products"
              role="search"
              onSubmit={() => {
                setMobileSearchOpen(false);
                setSearchOpen(false);
              }}
              className="flex items-center gap-2"
            >
              <label className="sr-only" htmlFor="mobile-header-product-search">
                Search products
              </label>
              <div className="relative flex-1">
                <input
                  ref={mobileSearchInputRef}
                  id="mobile-header-product-search"
                  type="search"
                  name="search"
                  value={searchQuery}
                  autoComplete="off"
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setSearchOpen(true);
                  }}
                  placeholder="Search remedies…"
                  className="h-10 w-full rounded-lg border border-[#d9d4c7] bg-white pl-3.5 pr-10 text-sm text-[#1d211d] placeholder:text-[#6f736b] focus:border-[#1c4532] focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label="Submit search"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer rounded-md p-1.5 text-[#595e56] hover:text-[#1c4532]"
                >
                  <svg aria-hidden="true" className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <circle cx="11" cy="11" r="7" strokeWidth="1.75" />
                    <path d="m16 16 4 4" strokeWidth="1.75" />
                  </svg>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setMobileSearchOpen(false)}
                aria-label="Close search"
                className="cursor-pointer rounded-lg p-2 text-[#595e56] hover:bg-[#f2ede3]"
              >
                <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </form>

            {trimmedQuery.length > 0 && (
              <div className="mt-2 overflow-hidden rounded-xl border border-[#e4dfd3] bg-white shadow-sm">
                {searchMatches.length === 0 ? (
                  <p className="px-4 py-4 text-center text-sm text-[#595e56]">
                    No products found for &ldquo;{searchQuery.trim()}&rdquo;
                  </p>
                ) : (
                  <>
                    <ul className="max-h-64 divide-y divide-[#e4dfd3] overflow-y-auto">
                      {searchMatches.map((product) => {
                        const thumb = product.images?.[0]?.url;
                        return (
                          <li key={product.id}>
                            <Link
                              href={`/product/${encodeURIComponent(product.slug)}`}
                              onClick={() => {
                                setMobileSearchOpen(false);
                                setSearchOpen(false);
                                setSearchQuery('');
                              }}
                              className="flex items-center gap-3 px-3.5 py-2.5 hover:bg-[#f2ede3]"
                            >
                              <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-[#e4dfd3] bg-[#f2ede3]">
                                {thumb ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={thumb}
                                    alt={product.name}
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <div className="flex h-full w-full items-center justify-center text-[10px] text-[#7c7f77]">
                                    RN
                                  </div>
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-sm font-medium text-[#1d211d]">
                                  {product.name}
                                </p>
                                <p className="font-mono-num mt-0.5 text-xs font-semibold text-[#1c4532]">
                                  {formatPrice(product.price)}
                                </p>
                              </div>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                    <Link
                      href={`/products?search=${encodeURIComponent(searchQuery.trim())}`}
                      onClick={() => {
                        setMobileSearchOpen(false);
                        setSearchOpen(false);
                      }}
                      className="block border-t border-[#e4dfd3] bg-[#f2ede3] px-4 py-2 text-center text-xs font-semibold text-[#1c4532]"
                    >
                      View all results
                    </Link>
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </header>

      {/* Mobile Menu Overlay */}
      {menuOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <button
            type="button"
            aria-label="Close menu"
            className="absolute inset-0 bg-black/50"
            onClick={() => setMenuOpen(false)}
          />

          <div
            id="storefront-mobile-navigation"
            className="absolute bottom-0 left-0 top-0 w-72 max-w-[85vw] overflow-y-auto shadow-xl"
            style={{
              backgroundColor: mobileMenuBg,
              color: mobileMenuText,
            }}
          >
            <div className="flex h-14 items-center justify-between border-b border-[#e4dfd3] px-4">
              <span className="font-display text-xl font-semibold text-[#1c4532]">Menu</span>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                className="-mr-2 p-2"
                aria-label="Close menu"
              >
                <svg className="h-6 w-6 text-gray-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <nav aria-label="Mobile navigation" className="p-4">
              <div className="space-y-1">
                {configuredNavigation ? (
                  navigationItems.map((item) => (
                    <Link
                      key={item.key}
                      href={item.href}
                      onClick={() => setMenuOpen(false)}
                      className="block rounded-lg px-3 py-2 text-sm font-medium hover:bg-black/5"
                      style={{ color: mobileMenuText }}
                    >
                      {item.label}
                    </Link>
                  ))
                ) : (
                  <>
                    <Link
                      href="/"
                      onClick={() => setMenuOpen(false)}
                      className="block rounded-lg px-3 py-2 text-sm font-medium hover:bg-black/5"
                      style={{ color: mobileMenuText }}
                    >
                      Home
                    </Link>
                    <Link
                      href="/products"
                      onClick={() => setMenuOpen(false)}
                      className="block rounded-lg px-3 py-2 text-sm font-medium hover:bg-black/5"
                      style={{ color: mobileMenuText }}
                    >
                      All Products
                    </Link>
                    <Link
                      href="/products?filter=offers"
                      onClick={() => setMenuOpen(false)}
                      className="block rounded-lg px-3 py-2 text-sm font-medium text-[#1c4532] hover:bg-[#edf3ef]"
                    >
                      Offers &amp; Deals
                    </Link>
                    <Link
                      href="/contact"
                      onClick={() => setMenuOpen(false)}
                      className="block rounded-lg px-3 py-2 text-sm font-medium hover:bg-black/5"
                      style={{ color: mobileMenuText }}
                    >
                      Contact Us
                    </Link>
                  </>
                )}
              </div>

              {activeCategories.length > 0 && (
                <div className="mt-4 border-t border-gray-100 pt-4">
                  <p className="mb-2 px-3 text-xs font-medium uppercase tracking-wider text-gray-400">
                    Categories
                  </p>
                  <div className="space-y-1">
                    {activeCategories.map((cat) => (
                      <Link
                        key={cat.id}
                        href={`/products?category=${encodeURIComponent(cat.slug)}`}
                        onClick={() => setMenuOpen(false)}
                        className="block rounded-lg px-3 py-2 text-sm text-gray-600 hover:bg-gray-50 hover:text-gray-900"
                      >
                        {cat.name}
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              <div className="mt-4 border-t border-gray-100 pt-4">
                <Link
                  href="/account"
                  onClick={() => setMenuOpen(false)}
                  className="block rounded-lg px-3 py-2 text-sm font-medium text-gray-900 hover:bg-gray-50"
                >
                  My Account
                </Link>
                <Link
                  href="/cart"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium text-gray-900 hover:bg-gray-50"
                >
                  <span>Cart</span>
                  {mounted && itemCount > 0 && (
                    <span className="font-mono-num rounded-full bg-[#1c4532] px-2 py-0.5 text-xs font-semibold text-[#faf8f4]">
                      {itemCount}
                    </span>
                  )}
                </Link>
              </div>
            </nav>
          </div>
        </div>
      )}
    </>
  );
}
