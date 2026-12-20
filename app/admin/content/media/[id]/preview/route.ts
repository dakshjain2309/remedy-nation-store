import { NextResponse } from 'next/server';
import { requireStoreAdmin } from '@/lib/admin/authorization';

const BUCKET = 'cms-draft-media';
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const CONTENT_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
]);
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type CmsMediaRow = {
  id: string;
  private_object_path: string;
  content_type: string;
  byte_size: number;
};

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function unavailable() {
  return NextResponse.json(
    { error: 'Preview is unavailable' },
    { status: 503, headers: { 'Cache-Control': 'private, no-store' } }
  );
}

function hasImageSignature(bytes: Uint8Array, contentType: string): boolean {
  switch (contentType) {
    case 'image/jpeg':
      return bytes.length >= 4 &&
        bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff &&
        bytes.at(-2) === 0xff && bytes.at(-1) === 0xd9;
    case 'image/png':
      return bytes.length >= 20 &&
        bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
        bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a &&
        bytes.at(-8) === 0x49 && bytes.at(-7) === 0x45 && bytes.at(-6) === 0x4e &&
        bytes.at(-5) === 0x44 && bytes.at(-4) === 0xae && bytes.at(-3) === 0x42 &&
        bytes.at(-2) === 0x60 && bytes.at(-1) === 0x82;
    case 'image/webp':
      return bytes.length >= 16 &&
        String.fromCharCode(...bytes.subarray(0, 4)) === 'RIFF' &&
        String.fromCharCode(...bytes.subarray(8, 12)) === 'WEBP' &&
        new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(4, true) + 8 === bytes.length;
    case 'image/avif':
      return bytes.length >= 16 &&
        String.fromCharCode(...bytes.subarray(4, 8)) === 'ftyp' &&
        ['avif', 'avis'].includes(String.fromCharCode(...bytes.subarray(8, 12)));
    default:
      return false;
  }
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) {
    return NextResponse.json(
      { error: 'Preview not found' },
      { status: 404, headers: { 'Cache-Control': 'private, no-store' } }
    );
  }

  try {
    const supabase = await requireStoreAdmin();
    const { data, error } = await supabase.rpc('cms_list_media_admin');
    if (error) {
      console.error('CMS preview authorization lookup failed:', error.code);
      return unavailable();
    }

    const media = ((data ?? []) as CmsMediaRow[]).find((row) => row.id === id);
    if (!media || !CONTENT_TYPES.has(media.content_type)) {
      return NextResponse.json(
        { error: 'Preview not found' },
        { status: 404, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const safePathPattern = new RegExp(
      '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/' +
      '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.(jpg|png|webp|avif)$',
      'i'
    );
    if (
      !safePathPattern.test(media.private_object_path) ||
      !Number.isInteger(media.byte_size) ||
      media.byte_size < 1 ||
      media.byte_size > MAX_IMAGE_BYTES
    ) {
      console.error('CMS preview metadata failed validation:', id);
      return unavailable();
    }

    const { data: image, error: downloadError } = await supabase.storage
      .from(BUCKET)
      .download(media.private_object_path);
    if (downloadError || !image) {
      console.error('CMS private preview download failed:', downloadError?.name ?? 'EMPTY_OBJECT');
      return unavailable();
    }

    if (
      image.size !== media.byte_size ||
      image.size > MAX_IMAGE_BYTES ||
      image.type !== media.content_type
    ) {
      console.error('CMS preview metadata did not match the stored object:', id);
      return unavailable();
    }

    const imageBuffer = await image.arrayBuffer();
    const bytes = new Uint8Array(imageBuffer);
    if (!hasImageSignature(bytes, media.content_type)) {
      console.error('CMS preview image signature validation failed:', id);
      return unavailable();
    }

    return new Response(imageBuffer, {
      status: 200,
      headers: {
        'Content-Type': media.content_type,
        'Content-Length': String(bytes.byteLength),
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    console.error('CMS preview request failed:', error);
    return unavailable();
  }
}
