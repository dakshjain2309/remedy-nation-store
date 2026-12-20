import { notFound } from 'next/navigation';
import PublishedInformationPage, {
  isInformationPageSlug,
} from '@/components/cms/PublishedInformationPage';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function InformationPage({
  params,
}: {
  params: Promise<{ informationPage: string }>;
}) {
  const { informationPage } = await params;
  if (!isInformationPageSlug(informationPage)) notFound();
  return <PublishedInformationPage slug={informationPage} />;
}
