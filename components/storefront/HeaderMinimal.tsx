'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useCartStore } from '@/lib/store/cart';
import { useCatalog } from '@/lib/store/use-catalog';
import {
  isSafeNavigationDestination,
  parseHomepageDocument,
  type HomepageHeaderNavigation,
  type HomepageNavigationItem,
  type HomepageThemeSettings,
} from '@/lib/cms/homepage-document';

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
  const [publishedNavigation, setPublishedNavigation] =
    useState<HomepageHeaderNavigation | null>(null);
  const [publishedTheme, setPublishedTheme] = useState<HomepageThemeSettings | null>(null);
  const itemCount = useCartStore((state) => state.getItemCount());
  const { categories } = useCatalog({ categoriesOnly: true });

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
        return await response.json() as { document?: unknown };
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

  const configuredNavigation = navigation ?? publishedNavigation;
  const configuredTheme = themeSettings ?? publishedTheme;
  const headerStyle = {
    backgroundColor: configuredNavigation?.background_color ?? '#ffffff',
    color: configuredNavigation?.text_color ?? '#111827',
  };
  const logoSize = configuredNavigation?.logo_size ?? 36;
  const headerFont = configuredTheme?.body_font ?? 'Inter';
  const navigationItems: HomepageNavigationItem[] = (configuredNavigation?.items ?? [])
    .filter((item) => item.visible && isSafeNavigationDestination(item.href));

  return (
    <>
      {configuredNavigation?.announcement && (
        <div className="px-4 py-2 text-center text-sm" style={headerStyle}>
          {configuredNavigation.announcement}
        </div>
      )}
      <header
        className={`${configuredNavigation?.sticky ?? true ? 'sticky' : 'relative'} top-0 z-50 border-b border-gray-100`}
        style={{ ...headerStyle, fontFamily: headerFont }}
      >
        <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between gap-2 sm:gap-4">
          {/* Mobile menu button */}
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            className="p-2 -ml-2 md:hidden"
            aria-label="Open menu"
            aria-expanded={menuOpen}
            aria-controls={menuOpen ? 'storefront-mobile-navigation' : undefined}
          >
            <svg className="w-6 h-6 text-gray-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>

          <Link href="/" className="flex items-center gap-2">
            {!logoFailed && (
              <Image
                src="/images/remedy-nation-logo.png"
                alt="Remedy Nation"
                width={logoSize}
                height={logoSize}
                onError={() => setLogoFailed(true)}
                style={{ width: logoSize, height: logoSize }}
                className="shrink-0 object-contain"
              />
            )}
            <span className="text-base font-semibold text-gray-900 sm:text-lg">
              <span style={{ color: configuredTheme?.primary_color ?? '#111827' }}>
              Remedy Nation
              </span>
            </span>
          </Link>

          {/* Desktop Navigation */}
          <nav
            aria-label="Main navigation"
            className="hidden min-w-0 flex-1 items-center overflow-x-auto ml-4 md:flex lg:ml-8"
            style={{ gap: configuredNavigation?.nav_spacing ?? 24 }}
          >
            {configuredNavigation
              ? navigationItems.map((item) => (
                <Link
                  key={item.key}
                  href={item.href}
                  className="shrink-0 whitespace-nowrap text-sm text-gray-600 hover:text-gray-900"
                  style={{ color: configuredNavigation?.text_color ?? '#4b5563' }}
                >
                  {item.label}
                </Link>
              ))
              : (
                <>
                  <Link href="/products" className="shrink-0 whitespace-nowrap text-sm text-gray-600 hover:text-gray-900">
                    All Products
                  </Link>
                  {categories.slice(0, 3).map((cat) => (
                    <Link
                      key={cat.id}
                      href={`/products?category=${cat.slug}`}
                      className="shrink-0 whitespace-nowrap text-sm text-gray-600 hover:text-gray-900"
                    >
                      {cat.name}
                    </Link>
                  ))}
                </>
              )}
          </nav>

          {configuredNavigation?.search_visible !== false && <form action="/products" role="search" className="flex min-w-0 items-center">
            <label className="sr-only" htmlFor="header-product-search">Search products</label>
            <input
              id="header-product-search"
              type="search"
              name="search"
              placeholder="Search"
              className="w-16 rounded-lg border border-gray-200 px-2 py-1.5 text-sm text-gray-900 placeholder:text-gray-500 focus:border-gray-500 focus:outline-none sm:w-32"
            />
            <button
              type="submit"
              aria-label="Search products"
              className="ml-1 rounded-lg px-2 py-2 text-sm text-gray-700 hover:bg-gray-100"
            >
              <svg aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <circle cx="11" cy="11" r="7" strokeWidth="1.5" />
                <path d="m16 16 4 4" strokeWidth="1.5" />
              </svg>
            </button>
          </form>}

          {/* Right side */}
          <div className="flex shrink-0 items-center gap-1">
            {/* Account link */}
            <Link
              href="/account"
              className="hidden sm:flex p-2 hover:bg-gray-50 rounded-full transition-colors"
              aria-label="Account"
            >
              <svg className="w-6 h-6 text-gray-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
            </Link>

            {/* Cart */}
            <Link
              href="/cart"
              className="relative p-2 hover:bg-gray-50 rounded-full transition-colors"
              aria-label="Cart"
            >
              <svg className="w-6 h-6 text-gray-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
              </svg>
              {mounted && itemCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 w-5 h-5 bg-black text-white text-xs font-medium rounded-full flex items-center justify-center">
                  {itemCount > 9 ? '9+' : itemCount}
                </span>
              )}
            </Link>
          </div>
        </div>
      </header>

      {/* Mobile Menu Overlay */}
      {menuOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          {/* Backdrop */}
          <button
            type="button"
            aria-label="Close menu"
            className="absolute inset-0 bg-black/50"
            onClick={() => setMenuOpen(false)}
          />

          {/* Menu Panel */}
          <div
            id="storefront-mobile-navigation"
            className="absolute top-0 left-0 bottom-0 w-72 max-w-[85vw] overflow-y-auto shadow-xl"
            style={{
              backgroundColor: configuredNavigation?.mobile_menu_background ?? '#ffffff',
              color: configuredNavigation?.mobile_menu_text ?? '#111827',
            }}
          >
            <div className="h-14 flex items-center justify-between px-4 border-b border-gray-100">
              <span className="font-semibold text-gray-900">Menu</span>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                className="p-2 -mr-2"
                aria-label="Close menu"
              >
                <svg className="w-6 h-6 text-gray-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <nav aria-label="Mobile navigation" className="p-4">
              {configuredNavigation ? (
                <div className="space-y-1">
                  {navigationItems.map((item) => (
                    <Link
                      key={item.key}
                      href={item.href}
                      onClick={() => setMenuOpen(false)}
                      className="block rounded-lg px-3 py-2 text-sm font-medium text-gray-900 hover:bg-gray-50"
                      style={{ color: configuredNavigation?.mobile_menu_text ?? '#111827' }}
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
              ) : (
                <>
                  <div className="space-y-1">
                    <Link
                      href="/"
                      onClick={() => setMenuOpen(false)}
                      className="block px-3 py-2 text-sm font-medium text-gray-900 rounded-lg hover:bg-gray-50"
                    >
                      Home
                    </Link>
                    <Link
                      href="/products"
                      onClick={() => setMenuOpen(false)}
                      className="block px-3 py-2 text-sm font-medium text-gray-900 rounded-lg hover:bg-gray-50"
                    >
                      All Products
                    </Link>
                  </div>

                  {categories.length > 0 && (
                    <div className="mt-4 pt-4 border-t border-gray-100">
                      <p className="px-3 text-xs font-medium text-gray-400 uppercase tracking-wider mb-2">
                        Categories
                      </p>
                      <div className="space-y-1">
                        {categories.map((cat) => (
                          <Link
                            key={cat.id}
                            href={`/products?category=${cat.slug}`}
                            onClick={() => setMenuOpen(false)}
                            className="block px-3 py-2 text-sm text-gray-600 rounded-lg hover:bg-gray-50 hover:text-gray-900"
                          >
                            {cat.name}
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}

              <div className="mt-4 pt-4 border-t border-gray-100">
                <Link
                  href="/account"
                  onClick={() => setMenuOpen(false)}
                  className="block px-3 py-2 text-sm font-medium text-gray-900 rounded-lg hover:bg-gray-50"
                >
                  My Account
                </Link>
                <Link
                  href="/cart"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center justify-between px-3 py-2 text-sm font-medium text-gray-900 rounded-lg hover:bg-gray-50"
                >
                  <span>Cart</span>
                  {mounted && itemCount > 0 && (
                    <span className="px-2 py-0.5 bg-black text-white text-xs rounded-full">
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
