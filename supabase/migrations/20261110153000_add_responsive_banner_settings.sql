BEGIN;

CREATE OR REPLACE FUNCTION public.cms_validate_document(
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
  document_key_count integer;
  banner_setting text;
  position_field text;
BEGIN
  IF jsonb_typeof(p_document) IS DISTINCT FROM 'object'
     OR jsonb_typeof(p_document->'schema_version') IS DISTINCT FROM 'number'
     OR p_document->>'schema_version' IS DISTINCT FROM '1'
     OR jsonb_typeof(p_document->'sections') IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'CMS document must contain schema_version 1 and a sections array';
  END IF;

  SELECT count(*) INTO document_key_count
  FROM jsonb_object_keys(p_document);
  IF document_key_count <> 2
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
        'mobile_media_id', 'media_id', 'product_ids',
        'desktop_aspect_ratio', 'mobile_aspect_ratio', 'image_fit',
        'image_position_x', 'image_position_y', 'banner_width'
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

    IF section_type NOT IN ('promotion', 'poster') AND (
      section ? 'desktop_aspect_ratio'
      OR section ? 'mobile_aspect_ratio'
      OR section ? 'image_fit'
      OR section ? 'image_position_x'
      OR section ? 'image_position_y'
      OR section ? 'banner_width'
    ) THEN
      RAISE EXCEPTION 'Responsive banner settings are only valid for promotion and poster sections';
    END IF;

    IF section_type IN ('promotion', 'poster') THEN
      FOREACH banner_setting IN ARRAY ARRAY[
        'desktop_aspect_ratio', 'mobile_aspect_ratio'
      ]
      LOOP
        IF section ? banner_setting AND (
          jsonb_typeof(section->banner_setting) IS DISTINCT FROM 'string'
          OR section->>banner_setting NOT IN (
            'original', '3:1', '16:9', '4:3', '1:1', '4:5', '3:4', '9:16'
          )
        ) THEN
          RAISE EXCEPTION 'Banner aspect ratios must use a supported value';
        END IF;
      END LOOP;

      IF section ? 'image_fit' AND (
        jsonb_typeof(section->'image_fit') IS DISTINCT FROM 'string'
        OR section->>'image_fit' NOT IN ('contain', 'cover')
      ) THEN
        RAISE EXCEPTION 'Banner image fit must be contain or cover';
      END IF;

      IF section ? 'banner_width' AND (
        jsonb_typeof(section->'banner_width') IS DISTINCT FROM 'string'
        OR section->>'banner_width' NOT IN ('contained', 'full_width')
      ) THEN
        RAISE EXCEPTION 'Banner width must be contained or full_width';
      END IF;

      FOREACH position_field IN ARRAY ARRAY[
        'image_position_x', 'image_position_y'
      ]
      LOOP
        IF section ? position_field THEN
          IF jsonb_typeof(section->position_field) IS DISTINCT FROM 'number' THEN
            RAISE EXCEPTION 'Banner image positions must be numbers from 0 to 100';
          END IF;
          IF (section->>position_field)::numeric < 0
             OR (section->>position_field)::numeric > 100 THEN
            RAISE EXCEPTION 'Banner image positions must be numbers from 0 to 100';
          END IF;
        END IF;
      END LOOP;
    END IF;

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
          '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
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

COMMIT;
