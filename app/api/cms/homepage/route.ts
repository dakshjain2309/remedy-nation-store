import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import {
  getVisibleSectionMediaIds,
  parseHomepageDocument,
} from '@/lib/cms/homepage-document';
import { isAllowedSupabaseUrl } from '@/lib/supabase/url';
import { getLiveStoreOrigin } from '@/lib/live-store';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CONTENT_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
]);

type PublishedPage = {
  slug?: unknown;
  document?: unknown;
  media?: unknown;
};

type PublishedMedia = {
  id?: unknown;
  content_type?: unknown;
  byte_size?: unknown;
  alt_text?: unknown;
};

function response(
  body: Record<string, unknown>,
  status = 200
) {
  return NextResponse.json(body, {
    status,
    headers: {
      'Cache-Control': 'no-store, max-age=0',
      'CDN-Cache-Control': 'no-store',
      'Cloudflare-CDN-Cache-Control': 'no-store',
    },
  });
}

export async function GET() {
  try {
    const url = String(process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
    const anonKey = String(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();

    if (
      !isAllowedSupabaseUrl(url) ||
      !anonKey ||
      anonKey.includes('placeholder')
    ) {
      const liveOrigin = getLiveStoreOrigin();
      if (liveOrigin) {
        try {
          const upstream = await fetch(`${liveOrigin}/api/cms/homepage`, {
            cache: 'no-store',
            signal: AbortSignal.timeout(8000),
          });
          if (upstream.ok) {
            const payload = await upstream.json() as PublishedPage;
            const parsedDoc = parseHomepageDocument(payload?.document);
            if (parsedDoc) {
              const allowedMediaIds = new Set(getVisibleSectionMediaIds(parsedDoc));
              const safeMedia = Array.isArray(payload?.media)
                ? payload.media.filter((value): value is Record<string, unknown> => {
                    if (!isRecord(value)) return false;
                    return (
                      typeof value.id === 'string' &&
                      UUID_PATTERN.test(value.id) &&
                      allowedMediaIds.has(value.id) &&
                      typeof value.content_type === 'string' &&
                      CONTENT_TYPES.has(value.content_type)
                    );
                  }).map((item) => ({
                    id: String(item.id),
                    url: `/api/cms/media/${item.id}`,
                    content_type: String(item.content_type),
                    byte_size: typeof item.byte_size === 'number' ? item.byte_size : 0,
                    alt_text: typeof item.alt_text === 'string' ? item.alt_text : '',
                  }))
                : [];
              return response({ document: parsedDoc, media: safeMedia });
            }
          }
        } catch (err) {
          console.warn('Live homepage CMS proxy unavailable:', err);
        }
      }
      return response({ document: null, media: [] });
    }

    const supabase = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await supabase.rpc('cms_get_published_page', {
      p_slug: 'homepage',
    });

    if (error) {
      if (isMissingCmsFunction(error.code)) {
        return response({ document: null, media: [] });
      }
      console.error('Published CMS homepage retrieval failed:', error.code);
      return response({ error: 'Published homepage content is temporarily unavailable' }, 503);
    }

    if (data == null) return response({ document: null, media: [] });
    if (!isRecord(data) || data.slug !== 'homepage') {
      console.error('Published CMS homepage response failed validation');
      return response({ document: null, media: [] });
    }

    const publishedPage = data as PublishedPage;
    const document = parseHomepageDocument(publishedPage.document);
    if (!document) {
      console.error('Published CMS homepage document failed validation');
      return response({ document: null, media: [] });
    }

    const publicDocument = {
      ...document,
      ...(document.pages
        ? { pages: document.pages.filter((page) => page.is_published && page.body.trim().length > 0) }
        : {}),
    };
    const mediaIds = new Set(getVisibleSectionMediaIds(publicDocument));
    const media: Array<{
      id: string;
      url: string;
      content_type: string;
      byte_size: number;
      alt_text: string;
    }> = [];

    if (Array.isArray(publishedPage.media)) {
      for (const value of publishedPage.media) {
        if (!isRecord(value)) continue;
        const item = value as PublishedMedia;
        if (
          typeof item.id !== 'string' ||
          !UUID_PATTERN.test(item.id) ||
          !mediaIds.has(item.id) ||
          typeof item.content_type !== 'string' ||
          !CONTENT_TYPES.has(item.content_type) ||
          typeof item.byte_size !== 'number' ||
          !Number.isInteger(item.byte_size) ||
          item.byte_size < 1 ||
          item.byte_size > 10 * 1024 * 1024 ||
          typeof item.alt_text !== 'string' ||
          item.alt_text.length > 500
        ) {
          continue;
        }

        media.push({
          id: item.id,
          url: `/api/cms/media/${item.id}`,
          content_type: item.content_type,
          byte_size: item.byte_size,
          alt_text: item.alt_text,
        });
      }
    }

    return response({ document: publicDocument, media });
  } catch (error) {
    console.error('Published CMS homepage request failed:', error);
    return response({ error: 'Published homepage content is temporarily unavailable' }, 503);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isMissingCmsFunction(code: string | undefined): boolean {
  return code === 'PGRST202' || code === '42883';
}
