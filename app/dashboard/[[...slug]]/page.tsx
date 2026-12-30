import { redirect } from 'next/navigation';

export const dynamic = 'force-dynamic';

const SAFE_SEGMENT = /^[a-z0-9-]+$/i;

export default async function DashboardRedirectPage({
  params,
}: {
  params: Promise<{ slug?: string[] }>;
}) {
  const { slug = [] } = await params;

  if (slug.length === 0) {
    redirect('/admin');
  }

  const safeSegments = slug.filter((segment) => SAFE_SEGMENT.test(segment));
  if (safeSegments.length !== slug.length) {
    redirect('/admin');
  }

  if (safeSegments[0] === 'homepage') {
    redirect('/admin/content/homepage');
  }

  redirect(`/admin/${safeSegments.join('/')}`);
}
