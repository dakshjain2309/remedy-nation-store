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
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#e5e5e0] pb-6 dark:border-[#2a2f2c]">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#171916] dark:text-[#f1f2ee]">
            Bulk Product Import / Export
          </h1>
          <p className="mt-1.5 text-[14px] text-[#5c615a] dark:text-[#9aa097]">
            Validate Excel changes before applying them. Imports are atomic and retain existing product data when cells are blank.
          </p>
        </div>
        <Link
          href="/admin/products"
          className="text-[13px] font-medium text-[#5c615a] hover:text-[#171916] dark:text-[#9aa097] dark:hover:text-[#f1f2ee]"
        >
          Back to products
        </Link>
      </div>
      <BulkProductManager />
    </main>
  );
}
