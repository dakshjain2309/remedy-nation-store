import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import BulkProductManager from '../BulkProductManager';

export const dynamic = 'force-dynamic';

export default async function BulkProductPage() {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect('/login?redirect=/admin/products/bulk');
  }
  const { data: isAdmin, error: adminError } = await supabase.rpc('is_store_admin');
  if (adminError || isAdmin !== true) redirect('/');

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <Link href="/admin/products" className="text-sm text-gray-600 hover:underline">
        ← Back to Product Management
      </Link>
      <div className="mt-5">
        <h1 className="text-2xl font-semibold text-gray-900">Bulk Product Import / Export</h1>
        <p className="mt-1 text-sm text-gray-600">
          Validate Excel changes before applying them. Imports are atomic and retain existing product data when cells are blank.
        </p>
      </div>
      <BulkProductManager />
    </main>
  );
}
