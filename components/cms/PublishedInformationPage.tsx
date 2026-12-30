'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Footer from '@/components/storefront/Footer';
import {
  INFORMATION_PAGE_SLUGS,
  parseHomepageDocument,
  type HomepageInformationPage,
} from '@/lib/cms/homepage-document';
import {
  REMEDY_NATION_DEFAULT_PAGES,
  useLocalCmsStore,
} from '@/lib/store/local-cms';
import { useErpStore } from '@/lib/store/erp-store';

const DEFAULT_SUPPORT_PHONE = '9069313737';

function normalizePhoneForLinks(raw: string): { display: string; tel: string; whatsapp: string } {
  const digits = raw.replace(/\D/g, '');
  if (!digits) {
    return {
      display: '+91 90693 13737',
      tel: '+919069313737',
      whatsapp: '919069313737',
    };
  }
  const intlDigits = digits.length === 10 ? `91${digits}` : digits;
  const formatted =
    digits.length === 10
      ? `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`
      : raw.trim();
  return {
    display: formatted,
    tel: `+${intlDigits}`,
    whatsapp: intlDigits,
  };
}

export default function PublishedInformationPage({ slug }: { slug: string }) {
  const [mounted, setMounted] = useState(false);
  const [publishedPage, setPublishedPage] = useState<HomepageInformationPage | null>(null);
  const [publishedPhone, setPublishedPhone] = useState('');
  const [loaded, setLoaded] = useState(false);

  const localHasCustomPages = useLocalCmsStore((state) => state.hasCustomPages);
  const localPages = useLocalCmsStore((state) => state.pages);
  const erpPhone = useErpStore((state) => state.settings.phone);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => setMounted(true));
    return () => window.cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/cms/homepage', { signal: controller.signal, cache: 'no-store' })
      .then(async (response) =>
        response.ok ? ((await response.json()) as { document?: unknown }) : null
      )
      .then((response) => {
        if (!response) return;
        const document = parseHomepageDocument(response.document);
        setPublishedPage(
          document?.pages?.find(
            (item) => item.slug === slug && item.is_published && item.body.trim().length > 0
          ) ?? null
        );
        const footerPhone = document?.footer_settings?.contact_phone?.trim();
        if (footerPhone) setPublishedPhone(footerPhone);
      })
      .catch((cause: unknown) => {
        if (cause instanceof Error && cause.name !== 'AbortError') {
          console.error('Published information page could not be loaded');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoaded(true);
      });
    return () => controller.abort();
  }, [slug]);

  const localMatch =
    mounted && localHasCustomPages
      ? localPages.find((item) => item.slug === slug) ?? null
      : null;

  const fallbackMatch =
    REMEDY_NATION_DEFAULT_PAGES.find((item) => item.slug === slug) ?? null;

  const hasSubstantiveBody = (candidate: HomepageInformationPage | null) =>
    Boolean(candidate && candidate.is_published && candidate.body.trim().split(/\s+/).length >= 15);

  const page = hasSubstantiveBody(localMatch)
    ? localMatch
    : hasSubstantiveBody(publishedPage)
      ? publishedPage
      : fallbackMatch ?? publishedPage ?? localMatch;

  const phoneInfo = normalizePhoneForLinks(
    publishedPhone || (mounted ? erpPhone : '') || DEFAULT_SUPPORT_PHONE
  );
  const whatsappUrl = `https://wa.me/${phoneInfo.whatsapp}?text=${encodeURIComponent(
    'Hello Remedy Nation, I have a question about your products.'
  )}`;

  if (!loaded && !localMatch && !fallbackMatch) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-12" aria-busy="true">
        Loading page…
      </main>
    );
  }

  return (
    <div className="flex min-h-[calc(100vh-56px)] flex-col bg-[#faf8f4]">
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-12 sm:px-6">
        <nav aria-label="Breadcrumb" className="mb-8 flex items-center gap-2 text-sm text-[#595e56]">
          <Link href="/" className="hover:text-[#1c4532] hover:underline">
            Home
          </Link>
          <span aria-hidden="true">/</span>
          <span className="font-medium text-[#1d211d]">
            {page?.title ?? 'Page unavailable'}
          </span>
        </nav>

        {!page ? (
          <div>
            <h1 className="font-display text-3xl font-semibold text-[#1c4532]">Page unavailable</h1>
            <p className="mt-3 text-[#595e56]">This page has not been published yet.</p>
            <Link
              href="/"
              className="mt-5 inline-flex min-h-10 items-center rounded-lg bg-[#1c4532] px-4 py-2 text-sm font-semibold text-[#faf8f4] hover:bg-[#153526]"
            >
              Return home
            </Link>
          </div>
        ) : (
          <article className="rounded-xl border border-[#e4dfd3] bg-white/90 p-6 sm:p-10">
            <h1 className="font-display text-4xl font-semibold tracking-tight text-[#1c4532]">
              {page.title}
            </h1>
            <div className="mt-6 whitespace-pre-line text-[15px] leading-7 text-[#464b44]">
              {page.body}
            </div>

            {slug === 'contact' && (
              <div className="mt-8 rounded-xl border border-[#e4dfd3] bg-[#f2ede3]/70 p-5 sm:p-6">
                <h2 className="font-display text-2xl font-semibold text-[#1c4532]">
                  Quick Support
                </h2>
                <p className="mt-1 text-sm text-[#5c615a]">
                  Reach our Remedy Nation team directly on WhatsApp or by phone for product inquiries and order help.
                </p>
                <div className="mt-4 flex flex-wrap gap-3">
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#15803d] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#166534]"
                  >
                    <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M12.04 2a9.94 9.94 0 0 0-8.49 15.14L2 22l5-1.48A9.94 9.94 0 1 0 12.04 2Zm5.8 14.08c-.24.68-1.41 1.3-1.95 1.38-.5.07-1.13.1-1.82-.12-.42-.13-.96-.31-1.65-.61-2.9-1.25-4.79-4.18-4.94-4.38-.14-.2-1.18-1.57-1.18-3 0-1.42.75-2.12 1.02-2.41.27-.29.59-.36.79-.36h.57c.18 0 .43-.07.67.51.24.59.84 2.04.91 2.19.07.14.12.31.02.5-.1.2-.15.31-.3.48-.15.17-.31.38-.44.51-.15.15-.3.31-.13.6.17.29.75 1.24 1.62 2.01 1.11.99 2.05 1.3 2.34 1.44.29.15.46.12.63-.07.17-.2.73-.85.92-1.14.2-.29.39-.24.66-.14.27.1 1.71.81 2 .95.29.15.49.22.56.34.07.12.07.7-.17 1.38Z" />
                    </svg>
                    Chat on WhatsApp
                  </a>
                  <a
                    href={`tel:${phoneInfo.tel}`}
                    className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#e5e5e0] bg-white px-5 py-2.5 text-sm font-semibold text-[#171916] hover:bg-[#efefeb]"
                  >
                    <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={1.75}
                        d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"
                      />
                    </svg>
                    Call {phoneInfo.display}
                  </a>
                </div>
              </div>
            )}

            <div className="mt-8 flex flex-wrap gap-3 border-t border-[#e4dfd3] pt-6">
              <Link
                href="/products"
                className="inline-flex min-h-10 items-center rounded-lg bg-[#1c4532] px-4 py-2 text-sm font-semibold text-[#faf8f4] hover:bg-[#153526]"
              >
                Browse products
              </Link>
              {slug !== 'contact' && (
                <Link
                  href="/contact"
                  className="inline-flex min-h-10 items-center rounded-lg border border-[#e4dfd3] bg-[#faf8f4] px-4 py-2 text-sm font-medium text-[#1d211d] hover:bg-[#f2ede3]"
                >
                  Contact support
                </Link>
              )}
            </div>
          </article>
        )}
      </main>
      <Footer />
    </div>
  );
}

export function isInformationPageSlug(value: string): boolean {
  return INFORMATION_PAGE_SLUGS.some((slug) => slug === value);
}
