import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { isAllowedSupabaseUrl } from '@/lib/supabase/url';
import { getLiveStoreOrigin } from '@/lib/live-store';

const MEDIA_BUCKET = 'cms-published-media';
const MAX_IMAGE_SIZE = 10 * 1024 * 1024;
const ALLOWED_CONTENT_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
];
const UUID_V4_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type PublishedPage = {
  media?: Array<{ id?: unknown }>;
};

type CmsMedia = {
  published_object_path: string;
  content_type: string;
  byte_size: number;
};

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function isImageBytes(bytes: Uint8Array, contentType: string): boolean {
  switch (contentType) {
    case 'image/jpeg':
      return bytes.length >= 3 &&
        bytes[0] === 0xff &&
        bytes[1] === 0xd8 &&
        bytes[2] === 0xff;
    case 'image/png':
      return bytes.length >= 8 &&
        bytes[0] === 0x89 &&
        bytes[1] === 0x50 &&
        bytes[2] === 0x4e &&
        bytes[3] === 0x47 &&
        bytes[4] === 0x0d &&
        bytes[5] === 0x0a &&
        bytes[6] === 0x1a &&
        bytes[7] === 0x0a;
    case 'image/webp':
      return bytes.length >= 12 &&
        String.fromCharCode(...bytes.subarray(0, 4)) === 'RIFF' &&
        String.fromCharCode(...bytes.subarray(8, 12)) === 'WEBP';
    case 'image/avif':
      return bytes.length >= 12 &&
        String.fromCharCode(...bytes.subarray(4, 8)) === 'ftyp' &&
        ['avif', 'avis'].includes(String.fromCharCode(...bytes.subarray(8, 12)));
    default:
      return false;
  }
}

function unavailableResponse() {
  return NextResponse.json(
    { error: 'Media is temporarily unavailable' },
    {
      status: 503,
      headers: { 'Cache-Control': 'private, no-store' },
    }
  );
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  if (!UUID_V4_PATTERN.test(id)) {
    return NextResponse.json(
      { error: 'Media not found' },
      {
        status: 404,
        headers: { 'Cache-Control': 'private, no-store' },
      }
    );
  }

  try {
    const url = String(process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
    const anonKey = String(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();
    const serviceRoleKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

    if (
      !isAllowedSupabaseUrl(url) ||
      !anonKey ||
      anonKey.includes('placeholder') ||
      !serviceRoleKey ||
      serviceRoleKey.includes('placeholder')
    ) {
      const liveOrigin = getLiveStoreOrigin();
      if (liveOrigin) {
        try {
          const upstream = await fetch(`${liveOrigin}/api/cms/media/${id}`, {
            cache: 'no-store',
            signal: AbortSignal.timeout(10000),
          });
          if (upstream.ok) {
            const contentType = (upstream.headers.get('content-type') || '').split(';')[0].trim();
            if (ALLOWED_CONTENT_TYPES.includes(contentType)) {
              const buffer = await upstream.arrayBuffer();
              if (buffer.byteLength > 0 && buffer.byteLength <= MAX_IMAGE_SIZE) {
                const bytes = new Uint8Array(buffer);
                if (isImageBytes(bytes, contentType)) {
                  return new Response(buffer, {
                    status: 200,
                    headers: {
                      'Content-Type': contentType,
                      'Content-Length': String(bytes.byteLength),
                      'Cache-Control': 'private, no-store',
                      'X-Content-Type-Options': 'nosniff',
                    },
                  });
                }
              }
            }
          }
        } catch (err) {
          console.warn('Live CMS media proxy unavailable:', err);
        }
      }
      return unavailableResponse();
    }

    const publicClient = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const serviceClient = createClient(url, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: publishedPage, error: pageError } = await publicClient.rpc(
      'cms_get_published_page',
      { p_slug: 'homepage' }
    );
    if (pageError) {
      console.error('CMS published-media authorization failed:', pageError.code);
      return unavailableResponse();
    }

    const page = publishedPage as PublishedPage | null;
    const isReferencedByPublishedPage = Array.isArray(page?.media) &&
      page.media.some((media) => media.id === id);
    if (!isReferencedByPublishedPage) {
      return NextResponse.json(
        { error: 'Media not found' },
        {
          status: 404,
          headers: { 'Cache-Control': 'private, no-store' },
        }
      );
    }

    const { data: media, error: mediaError } = await serviceClient
      .from('cms_media')
      .select('published_object_path, content_type, byte_size')
      .eq('id', id)
      .maybeSingle();

    if (mediaError) {
      console.error('CMS media metadata lookup failed:', mediaError.code);
      return unavailableResponse();
    }

    const metadata = media as CmsMedia | null;
    if (
      !metadata?.published_object_path ||
      !new RegExp(
        `^${id}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.(jpg|png|webp|avif)$`,
        'i'
      ).test(metadata.published_object_path) ||
      !ALLOWED_CONTENT_TYPES.includes(metadata.content_type) ||
      !Number.isInteger(metadata.byte_size) ||
      metadata.byte_size < 1 ||
      metadata.byte_size > MAX_IMAGE_SIZE
    ) {
      return NextResponse.json(
        { error: 'Media not found' },
        {
          status: 404,
          headers: { 'Cache-Control': 'private, no-store' },
        }
      );
    }

    const { data: image, error: storageError } = await serviceClient.storage
      .from(MEDIA_BUCKET)
      .download(metadata.published_object_path);

    if (storageError || !image) {
      console.error('CMS media storage download failed:', storageError?.message);
      return unavailableResponse();
    }

    if (
      image.size !== metadata.byte_size ||
      image.size > MAX_IMAGE_SIZE ||
      image.type !== metadata.content_type
    ) {
      console.error('CMS media metadata does not match the stored object');
      return unavailableResponse();
    }

    const imageBuffer = await image.arrayBuffer();
    const bytes = new Uint8Array(imageBuffer);
    if (!isImageBytes(bytes, metadata.content_type)) {
      console.error('CMS media content failed image signature validation');
      return unavailableResponse();
    }

    const { data: confirmedPage, error: confirmationError } =
      await publicClient.rpc('cms_get_published_page', {
        p_slug: 'homepage',
      });
    if (confirmationError) {
      console.error('CMS published-media revalidation failed:', confirmationError.code);
      return unavailableResponse();
    }
    const confirmedMedia = (confirmedPage as PublishedPage | null)?.media;
    if (!Array.isArray(confirmedMedia) || !confirmedMedia.some((item) => item.id === id)) {
      return NextResponse.json(
        { error: 'Media not found' },
        {
          status: 404,
          headers: { 'Cache-Control': 'private, no-store' },
        }
      );
    }

    return new Response(imageBuffer, {
      status: 200,
      headers: {
        'Content-Type': metadata.content_type,
        'Content-Length': String(bytes.byteLength),
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    console.error('CMS media request failed:', error);
    return unavailableResponse();
  }
}
