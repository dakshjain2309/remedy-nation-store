import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireStoreAdmin } from '@/lib/admin/authorization';
import { parseHomepageDocument } from '@/lib/cms/homepage-document';
import HistoryList, { type HistoryVersion } from './HistoryList';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const fetchCache = 'force-no-store';

type VersionRow = {
  id: string;
  version_number: number;
  document: unknown;
  created_at: string;
};

type PublicationEventRow = {
  id: string;
  version_id: string;
  action: 'publish' | 'rollback';
  created_at: string;
};

export default async function HomepageVersionHistoryPage() {
  let supabase: Awaited<ReturnType<typeof requireStoreAdmin>>;
  try {
    supabase = await requireStoreAdmin();
  } catch {
    redirect('/login?redirect=/admin/content/homepage/history');
  }

  const { data: page, error: pageError } = await supabase
    .from('cms_pages')
    .select('id, draft_version_id, published_version_id')
    .eq('slug', 'homepage')
    .maybeSingle();

  if (pageError) {
    if (isMissingCmsSchema(pageError.code)) return <CmsSetupState />;
    console.error('CMS version history page lookup failed:', pageError.code);
    return <LoadError />;
  }
  if (!page) return <CmsSetupState missingPage />;

  const [versionsResult, eventsResult] = await Promise.all([
    supabase
      .from('cms_page_versions')
      .select('id, version_number, document, created_at')
      .eq('page_id', page.id)
      .order('created_at', { ascending: false }),
    supabase
      .from('cms_publication_events')
      .select('id, version_id, action, created_at')
      .eq('page_id', page.id)
      .order('created_at', { ascending: false }),
  ]);

  if (versionsResult.error || eventsResult.error) {
    const error = versionsResult.error ?? eventsResult.error;
    if (isMissingCmsSchema(error?.code)) return <CmsSetupState />;
    console.error('CMS version history load failed:', error?.code);
    return <LoadError />;
  }

  const eventsByVersion = new Map<string, PublicationEventRow[]>();
  for (const event of (eventsResult.data ?? []) as PublicationEventRow[]) {
    const events = eventsByVersion.get(event.version_id) ?? [];
    events.push(event);
    eventsByVersion.set(event.version_id, events);
  }

  const versions: HistoryVersion[] = ((versionsResult.data ?? []) as VersionRow[]).map(
    (version) => {
      const document = parseHomepageDocument(version.document);
      const events = eventsByVersion.get(version.id) ?? [];
      const firstPublishedEvent = [...events]
        .filter((event) => event.action === 'publish' || event.action === 'rollback')
        .sort((left, right) => left.created_at.localeCompare(right.created_at))[0];

      return {
        id: version.id,
        version_number: version.version_number,
        created_at: version.created_at,
        published_at: firstPublishedEvent?.created_at ?? null,
        section_count: document?.sections.length ?? null,
        events: events.map((event) => ({
          action: event.action,
          created_at: event.created_at,
        })),
        is_current_draft: version.id === page.draft_version_id,
        is_currently_published: version.id === page.published_version_id,
        can_restore: events.length > 0,
      };
    }
  );

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <Link href="/admin/content/homepage" className="text-sm text-gray-600 hover:underline">
        ← Back to Homepage Editor
      </Link>
      <div className="mt-5">
        <p className="text-sm font-medium uppercase tracking-wide text-gray-500">Website content</p>
        <h1 className="mt-1 text-2xl font-semibold text-gray-900">Homepage Version History</h1>
        <p className="mt-2 max-w-3xl text-sm text-gray-600">
          Inspect saved versions and restore a version that was previously published. Restoring
          changes the live version only; it does not replace your current draft.
        </p>
      </div>
      <HistoryList versions={versions} />
    </main>
  );
}

function isMissingCmsSchema(code: string | undefined): boolean {
  return code === 'PGRST202' || code === 'PGRST205' || code === '42P01' || code === '42883';
}

function CmsSetupState({ missingPage = false }: { missingPage?: boolean }) {
  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <Link href="/admin/content/homepage" className="text-sm text-gray-600 hover:underline">
        ← Back to Homepage Editor
      </Link>
      <section className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-5 sm:p-6">
        <h1 className="text-xl font-semibold text-amber-950">Version history setup required</h1>
        <p className="mt-2 text-sm leading-6 text-amber-900">
          {missingPage
            ? 'The homepage CMS page record is missing.'
            : 'CMS version history is unavailable. Apply the reviewed Website Editor foundation migration in the intended Supabase environment, then reload this page.'}
        </p>
      </section>
    </main>
  );
}

function LoadError() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <Link href="/admin/content/homepage" className="text-sm text-gray-600 hover:underline">
        ← Back to Homepage Editor
      </Link>
      <p role="alert" className="mt-6 rounded-lg bg-red-50 p-4 text-sm text-red-700">
        Unable to load homepage version history. Please try again.
      </p>
    </main>
  );
}
