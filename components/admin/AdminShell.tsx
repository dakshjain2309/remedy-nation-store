'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';

export type AdminNavItem = {
  label: string;
  href: string;
  icon:
    | 'overview'
    | 'products'
    | 'display'
    | 'bulk'
    | 'orders'
    | 'homepage'
    | 'media'
    | 'customers'
    | 'shipping'
    | 'settings'
    | 'business'
    | 'invoice'
    | 'document'
    | 'sales'
    | 'purchase'
    | 'inventory'
    | 'supplier'
    | 'accounting'
    | 'expense'
    | 'payment'
    | 'gst'
    | 'reconcile'
    | 'report'
    | 'transfer'
    | 'vault';
  exact?: boolean;
};

export type AdminNavGroup = {
  label: string;
  defaultOpen?: boolean;
  items: AdminNavItem[];
};

type AdminShellProps = {
  mode: 'admin' | 'dashboard';
  items: AdminNavItem[];
  groups?: AdminNavGroup[];
  primaryAction?: {
    label: string;
    href: string;
  };
  children: ReactNode;
};

const THEME_STORAGE_KEY = 'rn-admin-theme';

function NavIcon({ name }: { name: AdminNavItem['icon'] }) {
  const cls = 'h-[18px] w-[18px] shrink-0';
  switch (name) {
    case 'overview':
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth={1.6} viewBox="0 0 24 24" aria-hidden="true">
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
      );
    case 'products':
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth={1.6} viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="m20.25 7.5-8.25-4.5-8.25 4.5m16.5 0-8.25 4.5m8.25-4.5v9l-8.25 4.5m0-9L3.75 7.5m8.25 4.5v9M3.75 7.5v9l8.25 4.5" />
        </svg>
      );
    case 'display':
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth={1.6} viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M11.48 3.499a.562.562 0 0 1 1.04 0l2.125 5.111a.563.563 0 0 0 .475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 0 0-.182.557l1.285 5.385a.562.562 0 0 1-.84.61l-4.725-2.885a.562.562 0 0 0-.586 0L6.982 20.54a.562.562 0 0 1-.84-.61l1.285-5.386a.562.562 0 0 0-.182-.557l-4.204-3.602a.562.562 0 0 1 .321-.988l5.518-.442a.563.563 0 0 0 .475-.345L11.48 3.5Z" />
        </svg>
      );
    case 'bulk':
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth={1.6} viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5m-13.5-9L12 3m0 0 4.5 4.5M12 3v13.5" />
        </svg>
      );
    case 'orders':
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth={1.6} viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 10.5V6a3.75 3.75 0 1 0-7.5 0v4.5m11.356-1.993 1.263 12c.07.665-.45 1.243-1.119 1.243H4.25a1.125 1.125 0 0 1-1.12-1.243l1.264-12A1.125 1.125 0 0 1 5.513 7.5h12.974c.576 0 1.059.435 1.119 1.007Z" />
        </svg>
      );
    case 'homepage':
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth={1.6} viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 0 1 6 3.75h12A2.25 2.25 0 0 1 20.25 6v12A2.25 2.25 0 0 1 18 20.25H6A2.25 2.25 0 0 1 3.75 18V6Zm0 3h16.5M9 9v11.25" />
        </svg>
      );
    case 'media':
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth={1.6} viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="m2.25 15.75 5.159-5.159a2.25 2.25 0 0 1 3.182 0l5.159 5.159m-1.5-1.5 1.409-1.409a2.25 2.25 0 0 1 3.182 0l2.909 2.909M3.75 21h16.5A1.5 1.5 0 0 0 21.75 19.5V4.5A1.5 1.5 0 0 0 20.25 3H3.75a1.5 1.5 0 0 0-1.5 1.5v15a1.5 1.5 0 0 0 1.5 1.5Zm10.5-11.25h.008v.008h-.008V9.75Z" />
        </svg>
      );
    case 'customers':
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth={1.6} viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 19.128a9.38 9.38 0 0 0 2.625.372 9.337 9.337 0 0 0 4.121-.952 4.125 4.125 0 0 0-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 0 1 8.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0 1 11.964-3.07M12 6.375a3.375 3.375 0 1 1-6.75 0 3.375 3.375 0 0 1 6.75 0Zm8.25 2.25a2.625 2.625 0 1 1-5.25 0 2.625 2.625 0 0 1 5.25 0Z" />
        </svg>
      );
    case 'shipping':
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth={1.6} viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 18.75a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m3 0h6m-9 0H3.375a1.125 1.125 0 0 1-1.125-1.125V14.25m17.25 4.5a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m3 0h1.125c.621 0 1.129-.504 1.09-1.124a17.902 17.902 0 0 0-3.213-9.193 2.056 2.056 0 0 0-1.58-.86H14.25M16.5 18.75h-2.25m0-11.177v-.958c0-.568-.422-1.048-.987-1.106a48.554 48.554 0 0 0-10.026 0 1.106 1.106 0 0 0-.987 1.106v7.635m12-6.677v6.677m0 4.5v-4.5m0 0h-12" />
        </svg>
      );
    case 'settings':
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth={1.6} viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="3" />
          <circle cx="12" cy="12" r="8" strokeDasharray="3 3" />
        </svg>
      );
    case 'business':
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth={1.6} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 20h16M6 20V9l6-4 6 4v11M10 14h4M10 17h4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'invoice':
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth={1.6} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3zM9 8h6M9 12h6M9 16h3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'document':
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth={1.6} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M7 3h7l5 5v13H7V3zM14 3v5h5M10 13h6M10 17h4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'sales':
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth={1.6} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 17l5-5 4 4 7-8M15 8h5v5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'purchase':
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth={1.6} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 7h16l-1.5 11h-13L4 7zM8 7V5a4 4 0 0 1 8 0v2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'inventory':
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth={1.6} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 8l8-4 8 4v8l-8 4-8-4V8zM4 8l8 4 8-4M12 12v8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'supplier':
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth={1.6} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 16V7h11v9M14 10h4l3 3v3h-7M7 18a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm11 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4z" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'accounting':
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth={1.6} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 4h14v16H5V4zM5 10h14M10 10v10M15 10v10" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'expense':
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth={1.6} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 4v16M8 8h7a2 2 0 0 1 0 4H9a2 2 0 0 0 0 4h7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'payment':
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth={1.6} viewBox="0 0 24 24" aria-hidden="true">
          <rect x="3" y="6" width="18" height="12" rx="2" />
          <path d="M3 10h18M7 15h4" strokeLinecap="round" />
        </svg>
      );
    case 'gst':
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth={1.6} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M4 12a8 8 0 1 0 16 0 8 8 0 0 0-16 0zm5 3l6-6M9.5 9.5h.01M14.5 14.5h.01" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'reconcile':
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth={1.6} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 8h10M12 5l3 3-3 3M19 16H9M12 13l-3 3 3 3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'report':
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth={1.6} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 20V10M12 20V4M19 20v-7" strokeLinecap="round" />
        </svg>
      );
    case 'transfer':
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth={1.6} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M8 4v12M5 13l3 3 3-3M16 20V8M13 11l3-3 3 3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'vault':
      return (
        <svg className={cls} fill="none" stroke="currentColor" strokeWidth={1.6} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 7h7l2 2h9v10H3V7z" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
  }
}

export default function AdminShell({ items, groups = [], primaryAction, children }: AdminShellProps) {
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isDark, setIsDark] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const g of groups) {
      initial[g.label] = g.defaultOpen !== false;
    }
    return initial;
  });

  // Sync persisted theme preference once on mount.
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      const shouldBeDark = saved === 'dark';
      document.documentElement.classList.toggle('dark', shouldBeDark);
      const id = window.requestAnimationFrame(() => setIsDark(shouldBeDark));
      return () => window.cancelAnimationFrame(id);
    } catch {
      return undefined;
    }
  }, []);

  // Keep website preview render route completely unframed so the iframe renders pure storefront UI.
  if (pathname?.startsWith('/admin/content/homepage/preview/render')) {
    return <>{children}</>;
  }

  const toggleTheme = () => {
    const next = !isDark;
    setIsDark(next);
    document.documentElement.classList.toggle('dark', next);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next ? 'dark' : 'light');
    } catch {
      // Ignore storage failures
    }
  };

  const isActive = (item: AdminNavItem) => {
    if (item.exact) return pathname === item.href;
    if (item.href === '/admin/products') {
      return pathname === '/admin/products' || pathname.startsWith('/admin/products/new');
    }
    return pathname === item.href || pathname.startsWith(`${item.href}/`);
  };

  const allGroupItems = groups.flatMap((g) => g.items);
  const activeGroup = groups.find((g) => g.items.some((item) => isActive(item)));
  const activeItem =
    items.find((item) => isActive(item)) ||
    allGroupItems.find((item) => isActive(item));
  const homeHref = '/admin';
  const sectionLabel = 'Admin';

  return (
    <div className="min-h-screen bg-[#f6f6f4] text-[#171916] dark:bg-[#111312] dark:text-[#f1f2ee] transition-colors duration-200">
      {/* Mobile backdrop */}
      {sidebarOpen && (
        <button
          type="button"
          aria-label="Close navigation menu"
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[248px] flex-col border-r border-[#e5e5e0] bg-white dark:border-[#2a2f2c] dark:bg-[#181b19] transition-transform duration-200 ease-out lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand lockup */}
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-[#e5e5e0] px-5 dark:border-[#2a2f2c]">
          <Link
            href={homeHref}
            onClick={() => setSidebarOpen(false)}
            className="flex items-center gap-2.5 text-[15px] font-semibold tracking-tight text-[#171916] dark:text-[#f1f2ee] whitespace-nowrap shrink-0"
          >
            <Image
              src="/assets/aistudio/logo_New_RN_47b05d87.jpg"
              alt="Remedy Nation"
              width={28}
              height={28}
              className="h-7 w-7 shrink-0 rounded-md object-contain bg-white"
            />
            <span>Remedy Nation</span>
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
            className="rounded-md p-1.5 text-[#5c615a] hover:bg-[#efefeb] hover:text-[#171916] dark:text-[#9aa097] dark:hover:bg-[#212522] dark:hover:text-[#f1f2ee] lg:hidden"
          >
            <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Navigation links */}
        <nav aria-label="Admin navigation" className="flex-1 overflow-y-auto px-3 py-4">
          <div className="space-y-1">
            {items.map((item) => {
              const active = isActive(item);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setSidebarOpen(false)}
                  className={`flex min-h-10 items-center gap-3 rounded-lg px-3 py-2 text-[14px] whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1c4532] dark:focus-visible:ring-[#3d7a5c] ${
                    active
                      ? 'bg-[#edf3ef] font-semibold text-[#1c4532] dark:bg-[#1d2b24] dark:text-[#7bc49f]'
                      : 'font-medium text-[#5c615a] hover:bg-[#f6f6f4] hover:text-[#171916] dark:text-[#9aa097] dark:hover:bg-[#212522] dark:hover:text-[#f1f2ee]'
                  }`}
                >
                  <NavIcon name={item.icon} />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </div>

          {groups.map((group) => {
            const expanded = openGroups[group.label] ?? true;
            return (
              <div key={group.label} className="mt-5 border-t border-[#e5e5e0] pt-4 dark:border-[#2a2f2c]">
                <button
                  type="button"
                  onClick={() =>
                    setOpenGroups((prev) => ({ ...prev, [group.label]: !expanded }))
                  }
                  aria-expanded={expanded}
                  className="flex w-full items-center justify-between rounded-md px-3 py-1.5 text-[12px] font-semibold tracking-wide text-[#5c615a] hover:text-[#171916] dark:text-[#9aa097] dark:hover:text-[#f1f2ee] cursor-pointer"
                >
                  <span className="whitespace-nowrap truncate">{group.label}</span>
                  <svg
                    className={`h-3.5 w-3.5 shrink-0 transition-transform duration-150 ${expanded ? 'rotate-180' : ''}`}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path d="M6 9l6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </button>
                {expanded && (
                  <div className="mt-1.5 space-y-0.5">
                    {group.items.map((item) => {
                      const active = isActive(item);
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          onClick={() => setSidebarOpen(false)}
                          className={`flex min-h-9 items-center gap-2.5 rounded-lg px-3 py-1.5 text-[13px] whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1c4532] dark:focus-visible:ring-[#3d7a5c] ${
                            active
                              ? 'bg-[#edf3ef] font-semibold text-[#1c4532] dark:bg-[#1d2b24] dark:text-[#7bc49f]'
                              : 'font-medium text-[#5c615a] hover:bg-[#f6f6f4] hover:text-[#171916] dark:text-[#9aa097] dark:hover:bg-[#212522] dark:hover:text-[#f1f2ee]'
                          }`}
                        >
                          <NavIcon name={item.icon} />
                          <span className="truncate">{item.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* Bottom utilities */}
        <div className="shrink-0 space-y-1 border-t border-[#e5e5e0] p-3 dark:border-[#2a2f2c]">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
            className="flex min-h-10 w-full items-center justify-between rounded-lg px-3 py-2 text-[13px] font-medium text-[#5c615a] hover:bg-[#f6f6f4] hover:text-[#171916] dark:text-[#9aa097] dark:hover:bg-[#212522] dark:hover:text-[#f1f2ee] transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-3 whitespace-nowrap shrink-0">
              {isDark ? (
                <svg className="h-[18px] w-[18px] shrink-0" fill="none" stroke="currentColor" strokeWidth={1.6} viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v2.25m6.364.386-1.591 1.591M21 12h-2.25m-.386 6.364-1.591-1.591M12 18.75V21m-4.773-4.227-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0Z" />
                </svg>
              ) : (
                <svg className="h-[18px] w-[18px] shrink-0" fill="none" stroke="currentColor" strokeWidth={1.6} viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21.752 15.002A9.72 9.72 0 0 1 18 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 0 0 3 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 0 0 9.002-5.998Z" />
                </svg>
              )}
              <span>{isDark ? 'Light mode' : 'Dark mode'}</span>
            </span>
          </button>

          <Link
            href="/"
            className="flex min-h-10 items-center gap-3 rounded-lg px-3 py-2 text-[13px] font-medium text-[#5c615a] hover:bg-[#f6f6f4] hover:text-[#171916] dark:text-[#9aa097] dark:hover:bg-[#212522] dark:hover:text-[#f1f2ee] transition-colors whitespace-nowrap shrink-0"
          >
            <svg className="h-[18px] w-[18px] shrink-0" fill="none" stroke="currentColor" strokeWidth={1.6} viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 6H5.25A2.25 2.25 0 0 0 3 8.25v10.5A2.25 2.25 0 0 0 5.25 21h10.5A2.25 2.25 0 0 0 18 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25" />
            </svg>
            <span>View storefront</span>
          </Link>
        </div>
      </aside>

      {/* Main workspace column */}
      <div className="flex min-h-screen flex-col lg:pl-[248px] print-reset-pad">
        {/* Sticky top header — strict breadcrumb left / single action right */}
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-4 border-b border-[#e5e5e0] bg-white/95 px-4 backdrop-blur-sm dark:border-[#2a2f2c] dark:bg-[#181b19]/95 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation menu"
              className="flex h-10 w-10 items-center justify-center rounded-lg text-[#5c615a] hover:bg-[#f6f6f4] hover:text-[#171916] dark:text-[#9aa097] dark:hover:bg-[#212522] dark:hover:text-[#f1f2ee] lg:hidden"
            >
              <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.75} viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />
              </svg>
            </button>
            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-[14px]">
              <Link
                href={homeHref}
                className="text-[#5c615a] hover:text-[#171916] dark:text-[#9aa097] dark:hover:text-[#f1f2ee] whitespace-nowrap shrink-0"
              >
                {sectionLabel}
              </Link>
              {activeGroup && (
                <>
                  <span aria-hidden="true" className="text-[#c7c9c2] dark:text-[#444b46]">/</span>
                  <span className="hidden sm:inline text-[#5c615a] dark:text-[#9aa097] whitespace-nowrap shrink-0">
                    {activeGroup.label}
                  </span>
                </>
              )}
              {activeItem && activeItem.href !== homeHref && (
                <>
                  <span aria-hidden="true" className="text-[#c7c9c2] dark:text-[#444b46]">/</span>
                  <span className="truncate font-semibold text-[#171916] dark:text-[#f1f2ee]">
                    {activeItem.label}
                  </span>
                </>
              )}
              {(!activeItem || activeItem.href === homeHref) && (
                <>
                  <span aria-hidden="true" className="text-[#c7c9c2] dark:text-[#444b46]">/</span>
                  <span className="truncate font-semibold text-[#171916] dark:text-[#f1f2ee]">
                    Overview
                  </span>
                </>
              )}
            </nav>
          </div>

          {primaryAction && (
            <Link
              href={primaryAction.href}
              className="inline-flex min-h-9 items-center justify-center rounded-lg bg-[#1c4532] px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#153526] dark:bg-[#3d7a5c] dark:hover:bg-[#4a8d6c] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1c4532] focus-visible:ring-offset-2"
            >
              {primaryAction.label}
            </Link>
          )}
        </header>

        {/* Viewport content */}
        <div className="flex-1">{children}</div>
      </div>
    </div>
  );
}
