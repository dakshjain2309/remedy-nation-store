import { NextResponse } from 'next/server';
import { loadCatalogServer } from '@/lib/catalog-server';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  try {
    const catalog = await loadCatalogServer();
    return NextResponse.json(catalog, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    console.error('Catalog retrieval failed:', error);
    return NextResponse.json({ error: 'Unable to load the product catalog' }, { status: 500 });
  }
}
