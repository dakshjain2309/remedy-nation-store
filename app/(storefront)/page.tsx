import type { Metadata } from 'next';
import HomePageClient from '@/components/storefront/HomePageClient';
import { loadCatalogServer } from '@/lib/catalog-server';
import { getSiteUrl } from '@/lib/seo';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const siteUrl = getSiteUrl();

export const metadata: Metadata = {
  alternates: {
    canonical: '/',
  },
  openGraph: {
    url: siteUrl,
  },
};

export default async function HomePage() {
  const { products, categories, display } = await loadCatalogServer();
  return (
    <HomePageClient
      initialProducts={products}
      initialCategories={categories}
      initialDisplay={display}
    />
  );
}
