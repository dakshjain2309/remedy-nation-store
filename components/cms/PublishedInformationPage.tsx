'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  INFORMATION_PAGE_SLUGS,
  parseHomepageDocument,
  type HomepageInformationPage,
} from '@/lib/cms/homepage-document';

export default function PublishedInformationPage({ slug }: { slug: string }) {
  const [page, setPage] = useState<HomepageInformationPage | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/cms/homepage', { signal: controller.signal, cache: 'no-store' })
      .then(async (response) => response.ok
        ? await response.json() as { document?: unknown }
        : null)
      .then((response) => {
        if (!response) return;
        const document = parseHomepageDocument(response.document);
        setPage(document?.pages?.find((item) =>
          item.slug === slug && item.is_published && item.body.trim().length > 0
        ) ?? null);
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

  if (!loaded) {
    return <main className="mx-auto max-w-4xl px-4 py-12" aria-busy="true">Loading page…</main>;
  }
  if (!page) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-12">
        <h1 className="text-2xl font-semibold text-gray-900">Page unavailable</h1>
        <p className="mt-3 text-gray-600">This page has not been published yet.</p>
        <Link href="/" className="mt-4 inline-block text-sm font-medium underline">Return home</Link>
      </main>
    );
  }
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-12">
      <article>
        <h1 className="text-3xl font-semibold text-gray-900">{page.title}</h1>
        <div className="mt-6 whitespace-pre-line text-base leading-7 text-gray-700">{page.body}</div>
      </article>
    </main>
  );
}

export function isInformationPageSlug(value: string): boolean {
  return INFORMATION_PAGE_SLUGS.some((slug) => slug === value);
}
