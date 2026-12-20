import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireStoreAdmin } from '@/lib/admin/authorization';
import MediaLibrary, { type MediaItem } from './MediaLibrary';

export const dynamic = 'force-dynamic';

type CmsMediaRow = {
  id: string;
  private_object_path: string;
  published_object_path: string | null;
  content_type: string;
  byte_size: number;
  alt_text: string;
  created_at: string;
};

export default async function CmsMediaPage() {
  let supabase: Awaited<ReturnType<typeof requireStoreAdmin>>;
  try {
    supabase = await requireStoreAdmin();
  } catch {
    redirect('/login?redirect=/admin/content/media');
  }

  const { data, error } = await supabase.rpc('cms_list_media_admin');
  if (error) {
    if (isMissingCmsFunction(error.code)) return <CmsSetupState />;
    console.error('CMS media library load failed:', error.code);
    return <MediaLoadError />;
  }

  const mediaRows = (data ?? []) as CmsMediaRow[];
  const items: MediaItem[] = mediaRows.map((row) => ({
    id: row.id,
    filename: row.private_object_path.split('/').at(-1) ?? 'CMS image',
    alt_text: row.alt_text,
    content_type: row.content_type,
    byte_size: row.byte_size,
    created_at: row.created_at,
    is_published: Boolean(row.published_object_path),
  }));

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <Link href="/admin" className="text-sm text-gray-600 hover:underline">
        ← Back to Dashboard
      </Link>
      <div className="mt-5">
        <p className="text-sm font-medium uppercase tracking-wide text-gray-500">Website content</p>
        <h1 className="mt-1 text-2xl font-semibold text-gray-900">CMS Media Library</h1>
        <p className="mt-2 max-w-3xl text-sm text-gray-600">
          Upload and manage images used by the structured Homepage Editor. Draft images remain in
          private storage.
        </p>
      </div>
      <MediaLibrary items={items} />
    </main>
  );
}

function isMissingCmsFunction(code: string | undefined): boolean {
  return code === 'PGRST202' || code === '42883';
}

function CmsSetupState() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <Link href="/admin" className="text-sm text-gray-600 hover:underline">
        ← Back to Dashboard
      </Link>
      <section className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-5 sm:p-6">
        <h1 className="text-xl font-semibold text-amber-950">Media Library setup required</h1>
        <p className="mt-2 text-sm leading-6 text-amber-900">
          The CMS media database functions are not available. Apply the Website Editor foundation migration in the intended
          Supabase environment, then reload this page. This page does not modify the database.
        </p>
      </section>
    </main>
  );
}

function MediaLoadError() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <Link href="/admin" className="text-sm text-gray-600 hover:underline">
        ← Back to Dashboard
      </Link>
      <p role="alert" className="mt-6 rounded-lg bg-red-50 p-4 text-sm text-red-700">
        Unable to load the CMS media library. Please try again.
      </p>
    </main>
  );
}
