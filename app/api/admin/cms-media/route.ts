import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { requireStoreAdmin } from '@/lib/admin/authorization';

const BUCKET = 'cms-draft-media';
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_REQUEST_BYTES = MAX_IMAGE_BYTES + 64 * 1024;
const CONTENT_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
]);

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function extensionFor(contentType: string): string {
  switch (contentType) {
    case 'image/jpeg':
      return 'jpg';
    case 'image/png':
      return 'png';
    case 'image/webp':
      return 'webp';
    case 'image/avif':
      return 'avif';
    default:
      throw new Error('Unsupported image format.');
  }
}

function hasImageSignature(bytes: Uint8Array, contentType: string): boolean {
  switch (contentType) {
    case 'image/jpeg':
      return bytes.length >= 4 &&
        bytes[0] === 0xff &&
        bytes[1] === 0xd8 &&
        bytes[2] === 0xff &&
        bytes.at(-2) === 0xff &&
        bytes.at(-1) === 0xd9;
    case 'image/png':
      return bytes.length >= 20 &&
        bytes[0] === 0x89 &&
        bytes[1] === 0x50 &&
        bytes[2] === 0x4e &&
        bytes[3] === 0x47 &&
        bytes[4] === 0x0d &&
        bytes[5] === 0x0a &&
        bytes[6] === 0x1a &&
        bytes[7] === 0x0a &&
        bytes.at(-8) === 0x49 &&
        bytes.at(-7) === 0x45 &&
        bytes.at(-6) === 0x4e &&
        bytes.at(-5) === 0x44 &&
        bytes.at(-4) === 0xae &&
        bytes.at(-3) === 0x42 &&
        bytes.at(-2) === 0x60 &&
        bytes.at(-1) === 0x82;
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

export async function POST(request: Request) {
  const contentLength = Number(request.headers.get('content-length') ?? 0);
  if (contentLength > MAX_REQUEST_BYTES) {
    return NextResponse.json(
      { error: 'The upload must be 10 MB or smaller.' },
      { status: 413, headers: { 'Cache-Control': 'private, no-store' } }
    );
  }

  let supabase: Awaited<ReturnType<typeof requireStoreAdmin>>;
  try {
    supabase = await requireStoreAdmin();
  } catch {
    return NextResponse.json(
      { error: 'Administrator access is required.' },
      { status: 401, headers: { 'Cache-Control': 'private, no-store' } }
    );
  }

  try {
    const formData = await request.formData();
    const file = formData.get('image');
    const altTextValue = formData.get('alt_text');
    const altText = typeof altTextValue === 'string' ? altTextValue.trim() : '';

    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json(
        { error: 'Choose an image to upload.' },
        { status: 400, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }
    if (!CONTENT_TYPES.has(file.type)) {
      return NextResponse.json(
        { error: 'Upload a JPG, PNG, WebP, or AVIF image.' },
        { status: 400, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }
    if (file.size > MAX_IMAGE_BYTES) {
      return NextResponse.json(
        { error: 'The image must be 10 MB or smaller.' },
        { status: 413, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }
    if (altText.length > 500) {
      return NextResponse.json(
        { error: 'Alternative text must be 500 characters or fewer.' },
        { status: 400, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!hasImageSignature(bytes, file.type)) {
      return NextResponse.json(
        { error: 'The file contents do not match a supported image format.' },
        { status: 400, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();
    if (userError || !user) {
      return NextResponse.json(
        { error: 'Administrator authentication is required.' },
        { status: 401, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const objectPath = `${user.id}/${crypto.randomUUID()}.${extensionFor(file.type)}`;
    const { error: uploadError } = await supabase.storage
      .from(BUCKET)
      .upload(objectPath, bytes, {
        contentType: file.type,
        cacheControl: '0',
        upsert: false,
      });

    if (uploadError) {
      console.error('CMS draft image upload failed:', uploadError.name);
      return NextResponse.json(
        { error: 'Unable to upload the image. Check that the Website Editor foundation migration is installed and try again.' },
        { status: 503, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    const { error: registrationError } = await supabase.rpc('cms_register_media', {
      p_private_object_path: objectPath,
      p_content_type: file.type,
      p_byte_size: file.size,
      p_alt_text: altText,
    });

    if (registrationError) {
      const { error: cleanupError } = await supabase.storage
        .from(BUCKET)
        .remove([objectPath]);
      if (cleanupError) {
        console.error('CMS media registration and orphan cleanup failed:', {
          registrationCode: registrationError.code,
          cleanupName: cleanupError.name,
        });
        return NextResponse.json(
          { error: 'Registration failed and automatic cleanup was unsuccessful. Contact an administrator.' },
          { status: 500, headers: { 'Cache-Control': 'private, no-store' } }
        );
      }

      console.error('CMS media registration failed; uploaded object was cleaned up:', registrationError.code);
      return NextResponse.json(
        { error: 'Unable to register the image. The uploaded object was removed; verify the Website Editor foundation migration and try again.' },
        { status: 503, headers: { 'Cache-Control': 'private, no-store' } }
      );
    }

    revalidatePath('/admin/content/media');
    revalidatePath('/admin/content/homepage');

    return NextResponse.json(
      { success: true },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch (error) {
    console.error('CMS image upload request failed:', error);
    return NextResponse.json(
      { error: 'Unable to process the image upload. Please try again.' },
      { status: 500, headers: { 'Cache-Control': 'private, no-store' } }
    );
  }
}
