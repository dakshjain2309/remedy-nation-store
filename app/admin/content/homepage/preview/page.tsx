import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireStoreAdmin } from '@/lib/admin/authorization';
import ResponsiveWebsitePreview from './ResponsiveWebsitePreview';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';
export const metadata: Metadata = {
  title: 'Homepage Website Preview | Remedy Nation',
  robots: { index: false, follow: false },
};

export default async function HomepageDraftPreviewPage() {
  try {
    await requireStoreAdmin();
  } catch {
    redirect('/login?redirect=/admin/content/homepage/preview');
  }

  return (
    <main className="min-h-screen bg-gray-50 px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-6xl">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold uppercase tracking-wide text-amber-800">
              Saved draft preview
            </p>
            <h1 className="mt-1 text-2xl font-semibold text-gray-900">
              Preview Website
            </h1>
            <p className="mt-1 text-sm text-gray-600">
              This view uses the latest saved draft. Unsaved editor changes are not included.
            </p>
          </div>
          <Link
            href="/admin/content/homepage"
            className="inline-flex min-h-10 items-center rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-800 hover:bg-gray-50"
          >
            Back to Homepage Editor
          </Link>
        </div>
        <ResponsiveWebsitePreview />
      </div>
    </main>
  );
}
