import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import PublishedInformationPage from '@/components/cms/PublishedInformationPage';
import {
  DEFAULT_INFORMATION_PAGES,
  INFORMATION_PAGE_SLUGS,
} from '@/lib/cms/homepage-document';
import { getSiteUrl } from '@/lib/seo';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

function isInformationPageSlug(value: string): boolean {
  return INFORMATION_PAGE_SLUGS.some((slug) => slug === value);
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ informationPage: string }>;
}): Promise<Metadata> {
  const { informationPage } = await params;
  if (!isInformationPageSlug(informationPage)) return {};

  const siteUrl = getSiteUrl();
  const page = DEFAULT_INFORMATION_PAGES.find((item) => item.slug === informationPage);
  const title = page?.title || 'Information';
  const firstParagraph = page?.body?.split('\n\n')[0]?.replace(/\s+/g, ' ').trim() || '';
  const description =
    (firstParagraph.length > 155
      ? `${firstParagraph.slice(0, 152).trimEnd()}...`
      : firstParagraph) || `${title} – Remedy Nation by Rishabh Trading Company.`;

  return {
    title,
    description,
    alternates: {
      canonical: `/${informationPage}`,
    },
    openGraph: {
      url: `${siteUrl}/${informationPage}`,
      title: `${title} | Remedy Nation`,
      description,
    },
  };
}

export default async function InformationPage({
  params,
}: {
  params: Promise<{ informationPage: string }>;
}) {
  const { informationPage } = await params;
  if (!isInformationPageSlug(informationPage)) notFound();
  return <PublishedInformationPage slug={informationPage} />;
}
