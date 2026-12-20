BEGIN;

ALTER FUNCTION public.cms_validate_document(jsonb, boolean)
  RENAME TO cms_validate_document_with_header_navigation;

CREATE FUNCTION public.cms_validate_document(
  p_document jsonb,
  p_for_publish boolean DEFAULT false
)
RETURNS void
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $function$
DECLARE
  theme jsonb;
  theme_key_count integer;
  allowed_key text;
  expected_keys text[] := ARRAY[
    'primary_color', 'secondary_color', 'background_color', 'text_color',
    'button_color', 'button_text_color', 'border_radius',
    'card_border_radius', 'heading_font', 'body_font',
    'section_spacing', 'container_width'
  ];
BEGIN
  IF jsonb_typeof(p_document) IS DISTINCT FROM 'object' THEN
    RAISE EXCEPTION 'CMS document must be an object';
  END IF;

  IF p_document ? 'theme_settings' THEN
    theme := p_document->'theme_settings';
    IF jsonb_typeof(theme) IS DISTINCT FROM 'object' THEN
      RAISE EXCEPTION 'Theme settings must be an object';
    END IF;
    SELECT count(*) INTO theme_key_count FROM jsonb_object_keys(theme);
    IF theme_key_count <> cardinality(expected_keys) THEN
      RAISE EXCEPTION 'Theme settings contain unsupported or missing fields';
    END IF;
    FOR allowed_key IN SELECT jsonb_object_keys(theme)
    LOOP
      IF NOT (allowed_key = ANY(expected_keys)) THEN
        RAISE EXCEPTION 'Unsupported theme setting: %', allowed_key;
      END IF;
    END LOOP;

    FOREACH allowed_key IN ARRAY ARRAY[
      'primary_color', 'secondary_color', 'background_color', 'text_color',
      'button_color', 'button_text_color'
    ]
    LOOP
      IF jsonb_typeof(theme->allowed_key) IS DISTINCT FROM 'string'
         OR theme->>allowed_key !~ '^#[0-9A-Fa-f]{6}$' THEN
        RAISE EXCEPTION 'Theme colors must be six-digit hexadecimal colors';
      END IF;
    END LOOP;

    FOREACH allowed_key IN ARRAY ARRAY['border_radius', 'card_border_radius']
    LOOP
      IF jsonb_typeof(theme->allowed_key) IS DISTINCT FROM 'number'
         OR theme->>allowed_key !~ '^(0|4|8|12|16|20|24)$' THEN
        RAISE EXCEPTION 'Theme border radius is not supported';
      END IF;
    END LOOP;

    FOREACH allowed_key IN ARRAY ARRAY['heading_font', 'body_font']
    LOOP
      IF jsonb_typeof(theme->allowed_key) IS DISTINCT FROM 'string'
         OR theme->>allowed_key NOT IN ('Inter', 'Arial', 'Georgia') THEN
        RAISE EXCEPTION 'Theme font is not supported';
      END IF;
    END LOOP;

    IF jsonb_typeof(theme->'section_spacing') IS DISTINCT FROM 'number'
       OR theme->>'section_spacing' !~ '^(16|24|32|40|48|56|64)$'
       OR jsonb_typeof(theme->'container_width') IS DISTINCT FROM 'number'
       OR theme->>'container_width' !~ '^(1024|1152|1280|1440)$' THEN
      RAISE EXCEPTION 'Theme layout values are not supported';
    END IF;
  END IF;

  PERFORM public.cms_validate_document_with_header_navigation(
    p_document - 'theme_settings',
    p_for_publish
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.cms_validate_document(jsonb, boolean)
  FROM PUBLIC, anon, authenticated;

COMMIT;
