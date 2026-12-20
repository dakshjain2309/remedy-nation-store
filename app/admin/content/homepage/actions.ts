'use server';

import { revalidatePath } from 'next/cache';
import { requireStoreAdmin } from '@/lib/admin/authorization';
import {
  INFORMATION_PAGE_SLUGS,
  getReferencedSectionMediaIds,
  isSafeExternalHttpsUrl,
  isSafeNavigationDestination,
  parseHomepageDocument,
  type HomepageDocument,
} from '@/lib/cms/homepage-document';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MEDIA_PATH_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|avif)$/i;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const DRAFT_MEDIA_BUCKET = 'cms-draft-media';
const PUBLISHED_MEDIA_BUCKET = 'cms-published-media';
const MAX_SECTIONS = 30;

function navigationCategorySlugs(document: {
  header_navigation?: HomepageDocument['header_navigation'];
  sections: HomepageDocument['sections'];
  footer_settings?: HomepageDocument['footer_settings'];
}): string[] {
  return [...new Set(
    [
      ...(document.header_navigation?.items ?? [])
        .map((item) => /^\/products\?category=([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(item.href)?.[1])
        .filter((slug): slug is string => Boolean(slug)),
      ...document.sections.flatMap((section) =>
        section.type === 'category_showcase'
          ? section.category_slugs
          : 'button_href' in section && section.button_href
            ? [/^\/products\?category=([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(section.button_href)?.[1]]
                .filter((slug): slug is string => Boolean(slug))
            : []
      ),
      ...(document.footer_settings?.visible ? document.footer_settings.columns : [])
        .filter((column) => column.visible)
        .flatMap((column) => column.links)
        .filter((link) => link.visible)
        .map((link) => /^\/products\?category=([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(link.href)?.[1])
        .filter((slug): slug is string => Boolean(slug)),
    ]
  )];
}

async function validateNavigationCategories(
  supabase: Awaited<ReturnType<typeof requireStoreAdmin>>,
  document: HomepageDocument
): Promise<void> {
  const publishedPages = new Set(
    (document.pages ?? [])
      .filter((page) => page.is_published && page.body.trim().length > 0)
      .map((page) => `/${page.slug}`)
  );
  const configuredLinks = [
    ...(document.header_navigation?.items ?? []).map((item) => item.href),
    ...(document.footer_settings?.visible
      ? (document.footer_settings.columns ?? []).flatMap((column) =>
          column.visible
            ? column.links.filter((link) => link.visible).map((link) => link.href)
            : []
        )
      : []),
    ...document.sections
      .filter((section) => section.visible && 'button_href' in section && section.button_href)
      .map((section) => 'button_href' in section ? section.button_href : null)
      .filter((href): href is string => Boolean(href)),
  ];
  for (const href of configuredLinks) {
    if (isSafeExternalHttpsUrl(href)) continue;
    if (!isSafeNavigationDestination(href)) {
      throw new Error('Homepage links must use a supported storefront route or HTTPS URL.');
    }
    if (INFORMATION_PAGE_SLUGS.some((slug) => href === `/${slug}`) && !publishedPages.has(href)) {
      throw new Error('Homepage links to information pages require a published page with content.');
    }
  }

  const slugs = navigationCategorySlugs(document);
  if (slugs.length > 0) {
    const { data, error } = await supabase
      .from('categories')
      .select('slug')
      .eq('is_active', true)
      .in('slug', slugs);
    if (error) {
      console.error('CMS navigation category validation failed:', error.code);
      throw new Error('Unable to validate selected categories. Try again.');
    }
    if ((data ?? []).length !== slugs.length) {
      throw new Error('One or more selected categories are no longer available.');
    }
  }

  const productSlugs = [...new Set(configuredLinks
    .map((href) => /^\/product\/([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(href)?.[1])
    .filter((slug): slug is string => Boolean(slug)))];
  if (productSlugs.length > 0) {
    const { data, error } = await supabase
      .from('products')
      .select('slug')
      .eq('is_active', true)
      .in('slug', productSlugs);
    if (error) {
      console.error('CMS destination product validation failed:', error.code);
      throw new Error('Unable to validate selected product links. Try again.');
    }
    if ((data ?? []).length !== productSlugs.length) {
      throw new Error('One or more homepage links point to products that are no longer available.');
    }
  }
}

function cleanDocument(input: unknown): {
  document: HomepageDocument;
  mediaIds: string[];
  productIds: string[];
} {
  const parsed = parseHomepageDocument(input);
  if (!parsed) throw new Error('The homepage document contains invalid settings or sections.');
  if (parsed.sections.length > MAX_SECTIONS) {
    throw new Error('The homepage document may contain at most 30 sections.');
  }
  const sections = parsed.sections.map((section, order) => ({ ...section, order }));
  const normalized: HomepageDocument = { ...parsed, sections };
  const productIds = new Set<string>();
  for (const section of sections) {
    if (section.type === 'featured_products') {
      section.product_ids.forEach((id) => productIds.add(id));
    }
  }
  return {
    document: normalized,
    mediaIds: getReferencedSectionMediaIds(normalized),
    productIds: [...productIds],
  };
}

export async function saveHomepageDraft(input: unknown): Promise<{ versionId: string }> {
  const supabase = await requireStoreAdmin();
  const { document, mediaIds, productIds } = cleanDocument(input);
  await validateNavigationCategories(supabase, document);

  const { data: page, error: pageError } = await supabase
    .from('cms_pages')
    .select('id')
    .eq('slug', 'homepage')
    .maybeSingle();
  if (pageError || !page) {
    console.error('CMS homepage lookup failed:', pageError?.code ?? 'PAGE_NOT_FOUND');
    throw new Error('Unable to find the homepage CMS page. Confirm the CMS migration is installed.');
  }

  if (mediaIds.length > 0) {
    const { data: media, error } = await supabase.rpc('cms_list_media_admin');
    if (error) {
      console.error('CMS media validation failed:', error.code);
      throw new Error('Unable to validate selected images. Try again or remove the image selection.');
    }
    const availableMediaIds = new Set(
      (media ?? []).map((item: { id: string }) => item.id)
    );
    if (!mediaIds.every((id) => availableMediaIds.has(id))) {
      throw new Error('One or more selected images are unavailable. Select an image from the CMS media library.');
    }
  }

  if (productIds.length > 0) {
    const { data: products, error } = await supabase
      .from('products')
      .select('id')
      .in('id', productIds);
    if (error) {
      console.error('CMS product validation failed:', error.code);
      throw new Error('Unable to validate selected products. Try again.');
    }
    if ((products ?? []).length !== productIds.length) {
      throw new Error('One or more selected products no longer exist.');
    }
  }

  const { data: versionId, error: saveError } = await supabase.rpc('cms_save_draft', {
    p_page_id: page.id,
    p_document: document,
  });
  if (saveError || typeof versionId !== 'string' || !UUID_PATTERN.test(versionId)) {
    console.error('CMS draft save failed:', saveError?.code ?? 'INVALID_VERSION_ID');
    throw new Error('Unable to save the draft. Check the section details and try again.');
  }

  revalidatePath('/admin/content/homepage');
  return { versionId };
}

type CmsMediaRow = {
  id: string;
  private_object_path: string;
  published_object_path: string | null;
  content_type: string;
  byte_size: number;
};

function extensionFor(contentType: string): string | null {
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
      return null;
  }
}

function hasImageSignature(bytes: Uint8Array, contentType: string): boolean {
  switch (contentType) {
    case 'image/jpeg':
      return bytes.length >= 4 &&
        bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff &&
        bytes.at(-2) === 0xff && bytes.at(-1) === 0xd9;
    case 'image/png':
      return bytes.length >= 20 &&
        bytes[0] === 0x89 && bytes[1] === 0x50 &&
        bytes[2] === 0x4e && bytes[3] === 0x47 &&
        bytes[4] === 0x0d && bytes[5] === 0x0a &&
        bytes[6] === 0x1a && bytes[7] === 0x0a &&
        bytes.at(-8) === 0x49 && bytes.at(-7) === 0x45 &&
        bytes.at(-6) === 0x4e && bytes.at(-5) === 0x44 &&
        bytes.at(-4) === 0xae && bytes.at(-3) === 0x42 &&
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

async function promoteDraftMedia(
  supabase: Awaited<ReturnType<typeof requireStoreAdmin>>,
  media: CmsMediaRow
): Promise<void> {
  const extension = extensionFor(media.content_type);
  if (
    !UUID_PATTERN.test(media.id) ||
    !extension ||
    !Number.isInteger(media.byte_size) ||
    media.byte_size < 1 ||
    media.byte_size > MAX_IMAGE_BYTES ||
    !MEDIA_PATH_PATTERN.test(media.private_object_path) ||
    !media.private_object_path.endsWith(`.${extension}`)
  ) {
    throw new Error('A referenced image has invalid metadata. Review the media library and try again.');
  }

  if (media.published_object_path) {
    if (
      !MEDIA_PATH_PATTERN.test(media.published_object_path) ||
      !media.published_object_path.startsWith(`${media.id}/`) ||
      !media.published_object_path.endsWith(`.${extension}`)
    ) {
      throw new Error('A referenced published image has invalid metadata. Contact an administrator.');
    }
    return;
  }

  const { data: image, error: downloadError } = await supabase.storage
    .from(DRAFT_MEDIA_BUCKET)
    .download(media.private_object_path);
  if (downloadError || !image) {
    console.error('CMS draft media promotion download failed:', downloadError?.name ?? 'EMPTY_OBJECT');
    throw new Error('A referenced draft image could not be read. Check the media library and retry.');
  }
  if (
    image.size !== media.byte_size ||
    image.size > MAX_IMAGE_BYTES ||
    image.type !== media.content_type
  ) {
    throw new Error('A referenced draft image does not match its registered metadata.');
  }

  const bytes = new Uint8Array(await image.arrayBuffer());
  if (!hasImageSignature(bytes, media.content_type)) {
    throw new Error('A referenced draft image failed content validation.');
  }

  const filename = media.private_object_path.split('/').at(-1);
  if (!filename) {
    throw new Error('A referenced draft image has an invalid storage location.');
  }
  const publishedPath = `${media.id}/${filename}`;
  const { error: uploadError } = await supabase.storage
    .from(PUBLISHED_MEDIA_BUCKET)
    .upload(publishedPath, bytes, {
      contentType: media.content_type,
      cacheControl: '0',
      upsert: true,
    });
  if (uploadError) {
    console.error('CMS published media upload failed:', uploadError.name);
    throw new Error('A draft image could not be promoted. The current homepage remains published; retry publishing.');
  }

  const { error: registrationError } = await supabase.rpc('cms_mark_media_published', {
    p_media_id: media.id,
    p_published_object_path: publishedPath,
  });
  if (registrationError) {
    console.error('CMS published media registration failed:', registrationError.code);
    throw new Error('An image was copied but could not be registered. The current homepage remains published; retry publishing.');
  }
}

export async function publishHomepageDraft(
  expectedVersionId: unknown
): Promise<{ versionId: string; alreadyPublished: boolean }> {
  const supabase = await requireStoreAdmin();
  if (typeof expectedVersionId !== 'string' || !UUID_PATTERN.test(expectedVersionId)) {
    throw new Error('Select a valid saved draft before publishing.');
  }

  const { data: page, error: pageError } = await supabase
    .from('cms_pages')
    .select('id, draft_version_id, published_version_id')
    .eq('slug', 'homepage')
    .maybeSingle();
  if (pageError || !page) {
    console.error('CMS homepage publish lookup failed:', pageError?.code ?? 'PAGE_NOT_FOUND');
    throw new Error('Unable to find the homepage draft. Confirm the CMS migration is installed.');
  }

  if (page.draft_version_id !== expectedVersionId) {
    throw new Error('The saved draft changed or is no longer current. Refresh the editor before publishing.');
  }
  if (page.published_version_id === expectedVersionId) {
    return { versionId: expectedVersionId, alreadyPublished: true };
  }

  const { data: version, error: versionError } = await supabase
    .from('cms_page_versions')
    .select('document')
    .eq('id', expectedVersionId)
    .eq('page_id', page.id)
    .maybeSingle();
  if (versionError || !version) {
    console.error('CMS publish version lookup failed:', versionError?.code ?? 'VERSION_NOT_FOUND');
    throw new Error('Unable to load the saved draft. Refresh the editor and try again.');
  }

  const document = parseHomepageDocument(version.document);
  if (!document) {
    throw new Error('The saved draft is invalid and cannot be published. Review it in the editor.');
  }
  await validateNavigationCategories(supabase, document);

  const referencedMediaIds = getReferencedSectionMediaIds(document);
  const { data: versionMedia, error: relationError } = await supabase
    .from('cms_page_version_media')
    .select('media_id')
    .eq('version_id', expectedVersionId);
  if (relationError) {
    console.error('CMS publish media-reference lookup failed:', relationError.code);
    throw new Error('Unable to verify draft images. Check the CMS setup and try again.');
  }

  const linkedMediaIds = new Set(
    (versionMedia ?? []).map((row: { media_id: string }) => row.media_id)
  );
  if (
    linkedMediaIds.size !== referencedMediaIds.length ||
    referencedMediaIds.some((id) => !linkedMediaIds.has(id))
  ) {
    throw new Error('The saved draft image references are inconsistent. Save the draft again before publishing.');
  }

  if (referencedMediaIds.length > 0) {
    const { data: mediaRows, error: mediaError } = await supabase.rpc('cms_list_media_admin');
    if (mediaError) {
      console.error('CMS publish media lookup failed:', mediaError.code);
      throw new Error('Unable to load draft images for publishing. Check the CMS setup and retry.');
    }

    const mediaById = new Map(
      ((mediaRows ?? []) as CmsMediaRow[]).map((media) => [media.id, media])
    );
    for (const id of referencedMediaIds) {
      const media = mediaById.get(id);
      if (!media) {
        throw new Error('A referenced image is unavailable. Select an image from the CMS media library.');
      }
      await promoteDraftMedia(supabase, media);
    }
  }

  const { data: publishedVersionId, error: publishError } = await supabase.rpc(
    'cms_publish_version',
    {
      p_page_id: page.id,
      p_version_id: expectedVersionId,
      p_action: 'publish',
    }
  );
  let alreadyPublished = false;
  if (publishError || publishedVersionId !== expectedVersionId) {
    console.error('CMS homepage publish failed:', publishError?.code ?? 'INVALID_VERSION_ID');
    const { data: currentPage, error: confirmationError } = await supabase
      .from('cms_pages')
      .select('published_version_id')
      .eq('id', page.id)
      .maybeSingle();
    if (confirmationError || currentPage?.published_version_id !== expectedVersionId) {
      throw new Error(
        'Unable to confirm publication. The draft may have changed, or a product or image may be unavailable. Refresh the editor and review the live homepage status.'
      );
    }
    alreadyPublished = true;
  }

  revalidatePath('/');
  revalidatePath('/admin/content/homepage');
  revalidatePath('/admin/content/homepage/preview');
  revalidatePath('/admin/content/media');
  return { versionId: expectedVersionId, alreadyPublished };
}

export async function rollbackHomepageVersion(
  versionId: unknown
): Promise<{ versionId: string; alreadyCurrent: boolean }> {
  const supabase = await requireStoreAdmin();
  if (typeof versionId !== 'string' || !UUID_PATTERN.test(versionId)) {
    throw new Error('Select a valid homepage version to restore.');
  }

  const { data: page, error: pageError } = await supabase
    .from('cms_pages')
    .select('id, published_version_id')
    .eq('slug', 'homepage')
    .maybeSingle();
  if (pageError || !page) {
    console.error('CMS homepage rollback lookup failed:', pageError?.code ?? 'PAGE_NOT_FOUND');
    throw new Error('Unable to find the homepage. Confirm the CMS migration is installed.');
  }

  const { data: version, error: versionError } = await supabase
    .from('cms_page_versions')
    .select('id, document')
    .eq('id', versionId)
    .eq('page_id', page.id)
    .maybeSingle();
  if (versionError || !version) {
    console.error('CMS rollback target lookup failed:', versionError?.code ?? 'VERSION_NOT_FOUND');
    throw new Error('That version is not available for this homepage.');
  }
  const document = parseHomepageDocument(version.document);
  if (!document) {
    throw new Error('That homepage version is not available for publishing.');
  }
  await validateNavigationCategories(supabase, document);

  const { data: publicationEvent, error: eventError } = await supabase
    .from('cms_publication_events')
    .select('id')
    .eq('page_id', page.id)
    .eq('version_id', versionId)
    .limit(1)
    .maybeSingle();
  if (eventError || !publicationEvent) {
    if (eventError) {
      console.error('CMS rollback history lookup failed:', eventError.code);
    }
    throw new Error('Only a version that was previously published can be restored.');
  }

  if (page.published_version_id === versionId) {
    return { versionId, alreadyCurrent: true };
  }

  const { data: restoredVersionId, error: rollbackError } = await supabase.rpc(
    'cms_publish_version',
    {
      p_page_id: page.id,
      p_version_id: versionId,
      p_action: 'rollback',
    }
  );

  let alreadyCurrent = false;
  if (rollbackError || restoredVersionId !== versionId) {
    console.error('CMS homepage rollback failed:', rollbackError?.code ?? 'INVALID_VERSION_ID');
    const { data: currentPage, error: confirmationError } = await supabase
      .from('cms_pages')
      .select('published_version_id')
      .eq('id', page.id)
      .maybeSingle();
    if (confirmationError || currentPage?.published_version_id !== versionId) {
      throw new Error(
        'Unable to confirm the restore. The draft and published page were not changed by this request; refresh history and check the current homepage.'
      );
    }
    alreadyCurrent = true;
  }

  revalidatePath('/');
  revalidatePath('/admin/content/homepage');
  revalidatePath('/admin/content/homepage/history');
  revalidatePath(`/admin/content/homepage/history/${versionId}/preview`);
  revalidatePath('/admin/content/homepage/preview');

  return { versionId, alreadyCurrent };
}
