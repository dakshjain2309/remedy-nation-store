import type { Metadata } from 'next';
import HomepageDraftPreviewContent from '@/components/cms/HomepageDraftPreviewContent';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';
export const metadata: Metadata = {
  title: 'Homepage Draft Render | Remedy Nation',
  robots: { index: false, follow: false },
};

export default function HomepageDraftPreviewRenderPage() {
  return <HomepageDraftPreviewContent />;
}
