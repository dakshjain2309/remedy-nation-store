import { NextResponse } from 'next/server';
import { requireStoreAdmin } from '@/lib/admin/authorization';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET() {
  try {
    const supabase = await requireStoreAdmin();
    const { error } = await supabase
      .from('erp_business_settings')
      .select('singleton_key')
      .limit(1);

    if (error) {
      return NextResponse.json(
        {
          configured: false,
          migrationApplied: false,
          message: 'Run migration 20261229100000_add_erp_gst_system.sql on Supabase to enable cloud ERP persistence.',
        },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    return NextResponse.json(
      { configured: true, migrationApplied: true },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unauthorized';
    const status = message.includes('required') ? 401 : 503;
    return NextResponse.json(
      { configured: false, migrationApplied: false, error: message },
      { status, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
