import { notFound } from 'next/navigation';
import PublishedInformationPage from '@/components/cms/PublishedInformationPage';
import { INFORMATION_PAGE_SLUGS } from '@/lib/cms/homepage-document';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

function isInformationPageSlug(value: string): boolean {
  return INFORMATION_PAGE_SLUGS.some((slug) => slug === value);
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
