BEGIN;

DO $storage_policy_preflight$
DECLARE
  conflicting_policy_names text[];
BEGIN
  SELECT array_agg(policy.policyname ORDER BY policy.policyname)
  INTO conflicting_policy_names
  FROM pg_catalog.pg_policies AS policy
  WHERE policy.schemaname = 'storage'
    AND policy.tablename = 'objects'
    AND policy.policyname = ANY (ARRAY[
      'cms_draft_media_admin_all',
      'cms_published_media_admin_select',
      'cms_published_media_admin_insert',
      'cms_published_media_admin_update',
      'cms_published_media_admin_delete',
      'cms_media_anon_write_guard',
      'cms_media_authenticated_guard'
    ]);

  IF conflicting_policy_names IS NOT NULL THEN
    RAISE EXCEPTION
      'Storage policy name collision on storage.objects: %. Review existing policies and rename them before applying the Website Editor foundation migration.',
      array_to_string(conflicting_policy_names, ', ');
  END IF;
END;
$storage_policy_preflight$;

DO $authorization_check$
BEGIN
  IF to_regprocedure('public.is_store_admin()') IS NULL THEN
    RAISE EXCEPTION
      'Required public.is_store_admin() function is missing; verify the target database before applying this migration';
  END IF;
  IF NOT has_function_privilege(
    'authenticated', 'public.is_store_admin()', 'EXECUTE'
  ) THEN
    RAISE EXCEPTION
      'authenticated must retain EXECUTE on public.is_store_admin() for CMS RLS policies';
  END IF;
END;
$authorization_check$;

CREATE TABLE public.cms_pages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  draft_version_id uuid,
  published_version_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.cms_page_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  page_id uuid NOT NULL REFERENCES public.cms_pages(id) ON DELETE RESTRICT,
  version_number integer NOT NULL CHECK (version_number > 0),
  document jsonb NOT NULL,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (page_id, version_number),
  UNIQUE (id, page_id)
);

ALTER TABLE public.cms_pages
  ADD CONSTRAINT cms_pages_draft_version_same_page_fk
  FOREIGN KEY (draft_version_id, id)
  REFERENCES public.cms_page_versions (id, page_id)
  ON DELETE RESTRICT;

ALTER TABLE public.cms_pages
  ADD CONSTRAINT cms_pages_published_version_same_page_fk
  FOREIGN KEY (published_version_id, id)
  REFERENCES public.cms_page_versions (id, page_id)
  ON DELETE RESTRICT;

CREATE TABLE public.cms_media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  private_object_path text NOT NULL UNIQUE,
  published_object_path text UNIQUE,
  content_type text NOT NULL CHECK (
    content_type IN ('image/jpeg', 'image/png', 'image/webp', 'image/avif')
  ),
  byte_size bigint NOT NULL CHECK (byte_size > 0 AND byte_size <= 10485760),
  alt_text text NOT NULL DEFAULT '' CHECK (char_length(alt_text) <= 500),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz
);

CREATE TABLE public.cms_page_version_media (
  version_id uuid NOT NULL
    REFERENCES public.cms_page_versions(id) ON DELETE RESTRICT,
  media_id uuid NOT NULL
    REFERENCES public.cms_media(id) ON DELETE RESTRICT,
  PRIMARY KEY (version_id, media_id)
);

CREATE TABLE public.cms_publication_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  page_id uuid NOT NULL REFERENCES public.cms_pages(id) ON DELETE RESTRICT,
  version_id uuid NOT NULL,
  previous_version_id uuid,
  action text NOT NULL CHECK (action IN ('publish', 'rollback')),
  published_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (version_id, page_id)
    REFERENCES public.cms_page_versions(id, page_id) ON DELETE RESTRICT,
  FOREIGN KEY (previous_version_id, page_id)
    REFERENCES public.cms_page_versions(id, page_id) ON DELETE RESTRICT
);

CREATE INDEX cms_page_versions_page_created_idx
  ON public.cms_page_versions (page_id, created_at DESC);
CREATE INDEX cms_page_version_media_media_idx
  ON public.cms_page_version_media (media_id);
CREATE INDEX cms_publication_events_page_created_idx
  ON public.cms_publication_events (page_id, created_at DESC);

ALTER TABLE public.cms_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cms_page_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cms_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cms_page_version_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cms_publication_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE
  public.cms_pages,
  public.cms_page_versions,
  public.cms_media,
  public.cms_page_version_media,
  public.cms_publication_events
FROM PUBLIC, anon, authenticated;

GRANT SELECT ON
  public.cms_pages,
  public.cms_page_versions,
  public.cms_page_version_media,
  public.cms_publication_events
TO authenticated;

GRANT SELECT (
  id,
  published_object_path,
  content_type,
  byte_size,
  alt_text
)
  ON public.cms_media TO authenticated;

CREATE POLICY cms_pages_admin_select
  ON public.cms_pages FOR SELECT TO authenticated
  USING (public.is_store_admin());

CREATE POLICY cms_page_versions_admin_select
  ON public.cms_page_versions FOR SELECT TO authenticated
  USING (public.is_store_admin());

CREATE POLICY cms_media_admin_select
  ON public.cms_media FOR SELECT TO authenticated
  USING (public.is_store_admin());

CREATE POLICY cms_page_version_media_admin_select
  ON public.cms_page_version_media FOR SELECT TO authenticated
  USING (public.is_store_admin());

CREATE POLICY cms_publication_events_admin_select
  ON public.cms_publication_events FOR SELECT TO authenticated
  USING (public.is_store_admin());

CREATE FUNCTION public.cms_get_published_page(p_slug text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $function$
DECLARE
  page_slug text;
  published_version_id uuid;
  page_document jsonb;
  visible_sections jsonb;
  media_assets jsonb;
BEGIN
  IF p_slug IS NULL OR p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' THEN
    RETURN NULL;
  END IF;

  SELECT page.slug, page.published_version_id, version.document
  INTO page_slug, published_version_id, page_document
  FROM public.cms_pages AS page
  JOIN public.cms_page_versions AS version
    ON version.id = page.published_version_id
   AND version.page_id = page.id
  WHERE page.slug = p_slug;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT coalesce(jsonb_agg(sections.section ORDER BY sections.ordinality), '[]'::jsonb)
  INTO visible_sections
  FROM jsonb_array_elements(page_document->'sections')
    WITH ORDINALITY AS sections(section, ordinality)
  WHERE sections.section->'visible' = 'true'::jsonb;

  page_document := jsonb_set(
    page_document,
    '{sections}',
    visible_sections,
    false
  );

  SELECT coalesce(jsonb_agg(public_media.media_object), '[]'::jsonb)
  INTO media_assets
  FROM (
    SELECT DISTINCT media.id,
      jsonb_build_object(
        'id', media.id,
        'url', '/api/cms/media/' || media.id::text,
        'content_type', media.content_type,
        'byte_size', media.byte_size,
        'alt_text', media.alt_text
      ) AS media_object
    FROM public.cms_page_version_media AS version_media
    JOIN public.cms_media AS media
      ON media.id = version_media.media_id
    WHERE version_media.version_id = published_version_id
      AND media.published_object_path IS NOT NULL
      AND EXISTS (
        SELECT 1
        FROM jsonb_array_elements(visible_sections) AS sections(section)
        WHERE sections.section->>'desktop_media_id' = media.id::text
           OR sections.section->>'mobile_media_id' = media.id::text
           OR sections.section->>'media_id' = media.id::text
      )
  ) AS public_media;

  RETURN jsonb_build_object(
    'slug', page_slug,
    'document', page_document,
    'media', media_assets
  );
END;
$function$;

CREATE FUNCTION public.cms_reject_immutable_change()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $function$
BEGIN
  RAISE EXCEPTION 'CMS version and publication history rows are immutable';
END;
$function$;

CREATE TRIGGER cms_page_versions_immutable
  BEFORE UPDATE OR DELETE ON public.cms_page_versions
  FOR EACH ROW EXECUTE FUNCTION public.cms_reject_immutable_change();

CREATE TRIGGER cms_page_version_media_immutable
  BEFORE UPDATE OR DELETE ON public.cms_page_version_media
  FOR EACH ROW EXECUTE FUNCTION public.cms_reject_immutable_change();

CREATE TRIGGER cms_publication_events_immutable
  BEFORE UPDATE OR DELETE ON public.cms_publication_events
  FOR EACH ROW EXECUTE FUNCTION public.cms_reject_immutable_change();

CREATE FUNCTION public.cms_validate_document(
  p_document jsonb,
  p_for_publish boolean DEFAULT false
)
RETURNS void
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $function$
DECLARE
  section jsonb;
  section_key text;
  section_type text;
  section_order text;
  button_href text;
  button_text text;
  media_field text;
  media_value text;
  product_value text;
  seen_keys text[] := ARRAY[]::text[];
  allowed_key text;
BEGIN
  IF jsonb_typeof(p_document) IS DISTINCT FROM 'object'
     OR jsonb_typeof(p_document->'schema_version') IS DISTINCT FROM 'number'
     OR p_document->>'schema_version' IS DISTINCT FROM '1'
     OR jsonb_typeof(p_document->'sections') IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'CMS document must contain schema_version 1 and a sections array';
  END IF;

  IF jsonb_object_length(p_document) <> 2
     OR NOT (p_document ? 'schema_version')
     OR NOT (p_document ? 'sections') THEN
    RAISE EXCEPTION 'CMS document contains unsupported top-level fields';
  END IF;

  IF jsonb_array_length(p_document->'sections') > 30 THEN
    RAISE EXCEPTION 'CMS document may contain at most 30 sections';
  END IF;

  FOR section IN
    SELECT value FROM jsonb_array_elements(p_document->'sections')
  LOOP
    IF jsonb_typeof(section) IS DISTINCT FROM 'object' THEN
      RAISE EXCEPTION 'Every CMS section must be an object';
    END IF;

    FOR allowed_key IN SELECT jsonb_object_keys(section)
    LOOP
      IF allowed_key NOT IN (
        'key', 'type', 'visible', 'order', 'heading', 'description',
        'button_text', 'button_href', 'desktop_media_id',
        'mobile_media_id', 'media_id', 'product_ids'
      ) THEN
        RAISE EXCEPTION 'Unsupported CMS section field: %', allowed_key;
      END IF;
    END LOOP;

    section_key := section->>'key';
    section_type := section->>'type';
    section_order := section->>'order';

    IF section_key IS NULL OR section_key !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
       OR section_key = ANY(seen_keys) THEN
      RAISE EXCEPTION 'CMS section keys must be unique lowercase slugs';
    END IF;
    seen_keys := array_append(seen_keys, section_key);

    IF section_type IS NULL OR section_type NOT IN (
      'hero', 'promotion', 'poster', 'featured_products', 'text'
    ) THEN
      RAISE EXCEPTION 'Unsupported CMS section type: %', section_type;
    END IF;
    IF jsonb_typeof(section->'visible') IS DISTINCT FROM 'boolean'
       OR section_order IS NULL
       OR section_order !~ '^(0|[1-9][0-9]{0,3})$'
       OR section_order::numeric > 1000 THEN
      RAISE EXCEPTION 'CMS sections require a boolean visible flag and an integer order from 0 to 1000';
    END IF;

    IF char_length(coalesce(section->>'heading', '')) > 300
       OR char_length(coalesce(section->>'description', '')) > 5000
       OR char_length(coalesce(section->>'button_text', '')) > 100 THEN
      RAISE EXCEPTION 'CMS heading, description, or button text exceeds its length limit';
    END IF;

    button_text := section->>'button_text';
    button_href := section->>'button_href';
    IF (button_text IS NULL) <> (button_href IS NULL) THEN
      RAISE EXCEPTION 'CMS buttons require both button_text and button_href';
    END IF;
    IF button_href IS NOT NULL AND (
      left(button_href, 1) <> '/'
      OR left(button_href, 2) = '//'
      OR button_href ~ '[[:cntrl:]]'
      OR position(':' IN button_href) > 0
      OR position(E'\\' IN button_href) > 0
    ) THEN
      RAISE EXCEPTION 'CMS button destinations must be safe internal paths';
    END IF;

    FOREACH media_field IN ARRAY ARRAY[
      'desktop_media_id', 'mobile_media_id', 'media_id'
    ]
    LOOP
      media_value := section->>media_field;
      IF media_value IS NOT NULL AND media_value !~
        '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' THEN
        RAISE EXCEPTION 'CMS media references must be UUIDs';
      END IF;
    END LOOP;

    IF section ? 'product_ids' THEN
      IF jsonb_typeof(section->'product_ids') IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION 'product_ids must be an array containing at most 20 UUIDs';
      END IF;
      IF jsonb_array_length(section->'product_ids') > 20 THEN
        RAISE EXCEPTION 'product_ids must be an array containing at most 20 UUIDs';
      END IF;
      FOR product_value IN
        SELECT value FROM jsonb_array_elements_text(section->'product_ids')
      LOOP
        IF product_value !~
          '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' THEN
          RAISE EXCEPTION 'CMS product references must be UUIDs';
        END IF;
      END LOOP;
    END IF;

    IF p_for_publish AND (section->>'visible')::boolean THEN
      IF section_type = 'hero' AND section->>'desktop_media_id' IS NULL THEN
        RAISE EXCEPTION 'A visible hero section requires a desktop image before publishing';
      ELSIF section_type IN ('promotion', 'poster') AND section->>'media_id' IS NULL THEN
        RAISE EXCEPTION 'A visible promotion or poster section requires an image before publishing';
      ELSIF section_type = 'featured_products'
        AND coalesce(jsonb_array_length(section->'product_ids'), 0) = 0 THEN
        RAISE EXCEPTION 'A visible featured-products section requires at least one product';
      END IF;
    END IF;
  END LOOP;
END;
$function$;

CREATE FUNCTION public.cms_register_media(
  p_private_object_path text,
  p_content_type text,
  p_byte_size bigint,
  p_alt_text text DEFAULT ''
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $function$
DECLARE
  media_id uuid := gen_random_uuid();
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_store_admin() THEN
    RAISE EXCEPTION 'Administrator access is required' USING ERRCODE = '42501';
  END IF;
  IF p_private_object_path IS NULL
     OR p_private_object_path !~ (
       '^' || auth.uid()::text ||
       '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](jpg|png|webp|avif)$'
     )
     OR p_private_object_path LIKE '%..%' THEN
    RAISE EXCEPTION 'Invalid private media object path';
  END IF;
  IF p_content_type NOT IN ('image/jpeg', 'image/png', 'image/webp', 'image/avif')
     OR (split_part(p_private_object_path, '.', 2) = 'jpg' AND p_content_type <> 'image/jpeg')
     OR (split_part(p_private_object_path, '.', 2) = 'png' AND p_content_type <> 'image/png')
     OR (split_part(p_private_object_path, '.', 2) = 'webp' AND p_content_type <> 'image/webp')
     OR (split_part(p_private_object_path, '.', 2) = 'avif' AND p_content_type <> 'image/avif')
     OR p_byte_size IS NULL OR p_byte_size < 1 OR p_byte_size > 10485760
     OR char_length(coalesce(p_alt_text, '')) > 500 THEN
    RAISE EXCEPTION 'Invalid media metadata';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM storage.objects
    WHERE bucket_id = 'cms-draft-media'
      AND name = p_private_object_path
  ) THEN
    RAISE EXCEPTION 'Uploaded draft media object was not found';
  END IF;

  INSERT INTO public.cms_media (
    id, private_object_path, content_type, byte_size, alt_text, created_by
  )
  VALUES (
    media_id, p_private_object_path, p_content_type, p_byte_size,
    coalesce(p_alt_text, ''), auth.uid()
  );
  RETURN media_id;
END;
$function$;

CREATE FUNCTION public.cms_mark_media_published(
  p_media_id uuid,
  p_published_object_path text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $function$
DECLARE
  media_row public.cms_media%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_store_admin() THEN
    RAISE EXCEPTION 'Administrator access is required' USING ERRCODE = '42501';
  END IF;

  IF p_media_id IS NULL OR p_published_object_path IS NULL
     OR p_published_object_path !~ (
       '^' || p_media_id::text ||
       '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}[.](jpg|png|webp|avif)$'
     ) THEN
    RAISE EXCEPTION 'Invalid published media object path';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM storage.objects
    WHERE bucket_id = 'cms-published-media'
      AND name = p_published_object_path
  ) THEN
    RAISE EXCEPTION 'Promoted public media object was not found';
  END IF;
  SELECT * INTO media_row
  FROM public.cms_media
  WHERE id = p_media_id
  FOR UPDATE;
  IF NOT FOUND OR (
    media_row.published_object_path IS NOT NULL
    AND media_row.published_object_path <> p_published_object_path
  ) THEN
    RAISE EXCEPTION 'Media does not exist or already has a different published object';
  END IF;
  IF (split_part(p_published_object_path, '.', 2) = 'jpg' AND media_row.content_type <> 'image/jpeg')
     OR (split_part(p_published_object_path, '.', 2) = 'png' AND media_row.content_type <> 'image/png')
     OR (split_part(p_published_object_path, '.', 2) = 'webp' AND media_row.content_type <> 'image/webp')
     OR (split_part(p_published_object_path, '.', 2) = 'avif' AND media_row.content_type <> 'image/avif') THEN
    RAISE EXCEPTION 'Published media extension does not match its content type';
  END IF;

  UPDATE public.cms_media
  SET published_object_path = p_published_object_path,
      published_at = coalesce(published_at, now())
  WHERE id = p_media_id;
END;
$function$;

CREATE FUNCTION public.cms_list_media_admin()
RETURNS SETOF public.cms_media
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_store_admin() THEN
    RAISE EXCEPTION 'Administrator access is required' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
  SELECT media.*
  FROM public.cms_media AS media
  ORDER BY media.created_at DESC, media.id;
END;
$function$;

CREATE FUNCTION public.cms_save_draft(
  p_page_id uuid,
  p_document jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $function$
DECLARE
  page_row public.cms_pages%ROWTYPE;
  new_version_id uuid := gen_random_uuid();
  next_version_number integer;
  section jsonb;
  media_field text;
  media_id_value uuid;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_store_admin() THEN
    RAISE EXCEPTION 'Administrator access is required' USING ERRCODE = '42501';
  END IF;

  PERFORM public.cms_validate_document(p_document, false);

  SELECT * INTO page_row
  FROM public.cms_pages
  WHERE id = p_page_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'CMS page was not found';
  END IF;

  SELECT coalesce(max(version_number), 0) + 1
  INTO next_version_number
  FROM public.cms_page_versions
  WHERE page_id = p_page_id;

  INSERT INTO public.cms_page_versions (
    id, page_id, version_number, document, created_by
  )
  VALUES (
    new_version_id, p_page_id, next_version_number, p_document, auth.uid()
  );

  FOR section IN
    SELECT value FROM jsonb_array_elements(p_document->'sections')
  LOOP
    FOREACH media_field IN ARRAY ARRAY[
      'desktop_media_id', 'mobile_media_id', 'media_id'
    ]
    LOOP
      IF section->>media_field IS NOT NULL THEN
        media_id_value := (section->>media_field)::uuid;
        IF NOT EXISTS (
          SELECT 1 FROM public.cms_media
          WHERE id = media_id_value
        ) THEN
          RAISE EXCEPTION 'Referenced CMS media does not exist: %', media_id_value;
        END IF;
        INSERT INTO public.cms_page_version_media (version_id, media_id)
        VALUES (new_version_id, media_id_value)
        ON CONFLICT DO NOTHING;
      END IF;
    END LOOP;
  END LOOP;

  UPDATE public.cms_pages
  SET draft_version_id = new_version_id,
      updated_at = now()
  WHERE id = p_page_id;

  RETURN new_version_id;
END;
$function$;

CREATE FUNCTION public.cms_publish_version(
  p_page_id uuid,
  p_version_id uuid,
  p_action text DEFAULT 'publish'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $function$
DECLARE
  page_row public.cms_pages%ROWTYPE;
  target_version public.cms_page_versions%ROWTYPE;
  product_ids uuid[];
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_store_admin() THEN
    RAISE EXCEPTION 'Administrator access is required' USING ERRCODE = '42501';
  END IF;
  IF p_action NOT IN ('publish', 'rollback') THEN
    RAISE EXCEPTION 'Action must be publish or rollback';
  END IF;

  SELECT * INTO page_row
  FROM public.cms_pages
  WHERE id = p_page_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'CMS page was not found';
  END IF;

  SELECT * INTO target_version
  FROM public.cms_page_versions
  WHERE id = p_version_id
    AND page_id = p_page_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target version does not belong to this CMS page';
  END IF;

  IF p_action = 'publish' AND page_row.draft_version_id IS DISTINCT FROM p_version_id THEN
    RAISE EXCEPTION 'Only the current draft version can be published';
  END IF;
  IF p_action = 'rollback' AND NOT EXISTS (
    SELECT 1 FROM public.cms_publication_events
    WHERE page_id = p_page_id
      AND version_id = p_version_id
  ) THEN
    RAISE EXCEPTION 'Rollback target must have been published previously';
  END IF;

  PERFORM public.cms_validate_document(target_version.document, true);

  IF EXISTS (
    SELECT 1
    FROM public.cms_page_version_media AS version_media
    JOIN public.cms_media AS media ON media.id = version_media.media_id
    LEFT JOIN storage.objects AS object
      ON object.bucket_id = 'cms-published-media'
     AND object.name = media.published_object_path
    WHERE version_media.version_id = p_version_id
      AND (media.published_object_path IS NULL OR object.id IS NULL)
  ) THEN
    RAISE EXCEPTION 'Every referenced media item must be promoted before publishing';
  END IF;

  SELECT array_agg(DISTINCT (product_value)::uuid)
  INTO product_ids
  FROM jsonb_array_elements(target_version.document->'sections') AS sections(section)
  CROSS JOIN LATERAL jsonb_array_elements_text(
    coalesce(sections.section->'product_ids', '[]'::jsonb)
  ) AS products(product_value);

  IF coalesce(array_length(product_ids, 1), 0) > 0 AND EXISTS (
    SELECT 1
    FROM unnest(product_ids) AS selected(id)
    LEFT JOIN public.products AS product ON product.id = selected.id
    WHERE product.id IS NULL OR NOT product.is_active
  ) THEN
    RAISE EXCEPTION 'Featured products must exist and be active before publishing';
  END IF;

  INSERT INTO public.cms_publication_events (
    page_id, version_id, previous_version_id, action, published_by
  )
  VALUES (
    p_page_id,
    p_version_id,
    page_row.published_version_id,
    p_action,
    auth.uid()
  );

  UPDATE public.cms_pages
  SET published_version_id = p_version_id,
      updated_at = now()
  WHERE id = p_page_id;

  RETURN p_version_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.cms_validate_document(jsonb, boolean)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.cms_reject_immutable_change()
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.cms_get_published_page(text)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.cms_register_media(text, text, bigint, text)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.cms_mark_media_published(uuid, text)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.cms_list_media_admin()
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.cms_save_draft(uuid, jsonb)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.cms_publish_version(uuid, uuid, text)
  FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.cms_register_media(text, text, bigint, text)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.cms_get_published_page(text)
  TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cms_mark_media_published(uuid, text)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.cms_list_media_admin()
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.cms_save_draft(uuid, jsonb)
  TO authenticated;
GRANT EXECUTE ON FUNCTION public.cms_publish_version(uuid, uuid, text)
  TO authenticated;

INSERT INTO public.cms_pages (slug)
VALUES ('homepage')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO storage.buckets (
  id, name, public, file_size_limit, allowed_mime_types
)
VALUES (
  'cms-draft-media',
  'cms-draft-media',
  false,
  10485760,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/avif']
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (
  id, name, public, file_size_limit, allowed_mime_types
)
VALUES (
  'cms-published-media',
  'cms-published-media',
  false,
  10485760,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/avif']
)
ON CONFLICT (id) DO NOTHING;

DO $storage_bucket_check$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM storage.buckets
    WHERE id = 'cms-draft-media'
      AND public = false
      AND file_size_limit = 10485760
      AND allowed_mime_types @> ARRAY[
        'image/jpeg', 'image/png', 'image/webp', 'image/avif'
      ]::text[]
      AND cardinality(allowed_mime_types) = 4
  ) THEN
    RAISE EXCEPTION
      'cms-draft-media bucket is missing or has unsafe settings; review it manually';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM storage.buckets
    WHERE id = 'cms-published-media'
      AND public = false
      AND file_size_limit = 10485760
      AND allowed_mime_types @> ARRAY[
        'image/jpeg', 'image/png', 'image/webp', 'image/avif'
      ]::text[]
      AND cardinality(allowed_mime_types) = 4
  ) THEN
    RAISE EXCEPTION
      'cms-published-media bucket is missing or has unsafe settings; review it manually';
  END IF;
END;
$storage_bucket_check$;

CREATE POLICY cms_draft_media_admin_all
  ON storage.objects FOR ALL TO authenticated
  USING (
    bucket_id = 'cms-draft-media'
    AND public.is_store_admin()
  )
  WITH CHECK (
    bucket_id = 'cms-draft-media'
    AND public.is_store_admin()
  );

CREATE POLICY cms_published_media_admin_select
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'cms-published-media'
    AND public.is_store_admin()
  );

CREATE POLICY cms_published_media_admin_insert
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'cms-published-media'
    AND public.is_store_admin()
  );

CREATE POLICY cms_published_media_admin_update
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'cms-published-media'
    AND public.is_store_admin()
  )
  WITH CHECK (
    bucket_id = 'cms-published-media'
    AND public.is_store_admin()
  );

CREATE POLICY cms_published_media_admin_delete
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'cms-published-media'
    AND public.is_store_admin()
  );

CREATE POLICY cms_media_anon_write_guard
  ON storage.objects AS RESTRICTIVE FOR ALL TO anon
  USING (bucket_id NOT IN ('cms-draft-media', 'cms-published-media'))
  WITH CHECK (bucket_id NOT IN ('cms-draft-media', 'cms-published-media'));

CREATE POLICY cms_media_authenticated_guard
  ON storage.objects AS RESTRICTIVE FOR ALL TO authenticated
  USING (
    bucket_id NOT IN ('cms-draft-media', 'cms-published-media')
    OR public.is_store_admin()
  )
  WITH CHECK (
    bucket_id NOT IN ('cms-draft-media', 'cms-published-media')
    OR public.is_store_admin()
  );

COMMIT;
