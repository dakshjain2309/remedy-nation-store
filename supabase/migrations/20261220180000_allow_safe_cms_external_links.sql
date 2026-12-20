BEGIN;

ALTER FUNCTION public.cms_validate_document(jsonb, boolean)
  RENAME TO cms_validate_document_with_internal_link_support;

CREATE FUNCTION public.cms_external_https_url_is_valid(p_url text)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
SET search_path = pg_catalog
AS $function$
DECLARE
  safe_https_url_pattern text :=
    '^https://(:?@)?([^/@:?#[:space:]]+|\[[0-9A-Fa-f:.]+\])(:|:0*([0-9]{1,4}|[1-5][0-9]{4}|6[0-4][0-9]{3}|65[0-4][0-9]{2}|655[0-2][0-9]|6553[0-5]))?([/?#][^[:cntrl:]]*|\\[^[:cntrl:]]*)?$';
  malformed_percent_escape_pattern text :=
    '%([^0-9A-Fa-f]|$)|%[0-9A-Fa-f]([^0-9A-Fa-f]|$)';
BEGIN
  IF p_url IS NULL
     OR char_length(p_url) > 2048
     OR (p_url COLLATE "C") !~ '^[!-~]+$'
     OR p_url ~ malformed_percent_escape_pattern
     OR p_url !~* safe_https_url_pattern
     OR NOT public.cms_footer_url_authority_is_valid(
       substring(lower(p_url) FROM '^https://([^/?#]*)')
     ) THEN
    RETURN false;
  END IF;
  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.cms_external_https_url_is_valid(text)
  FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.cms_validate_document(
  p_document jsonb,
  p_for_publish boolean DEFAULT false
)
RETURNS void
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $function$
DECLARE
  validation_document jsonb := p_document;
  section_item jsonb;
  footer_column jsonb;
  footer_link jsonb;
  href text;
  item_index bigint;
  column_index bigint;
  link_index bigint;
  product_slug text;
BEGIN
  IF jsonb_typeof(validation_document) = 'object'
     AND jsonb_typeof(validation_document->'sections') = 'array' THEN
    FOR section_item, item_index IN
      SELECT value, ordinality
      FROM jsonb_array_elements(validation_document->'sections')
        WITH ORDINALITY AS section_rows(value, ordinality)
    LOOP
      IF jsonb_typeof(section_item) = 'object'
         AND jsonb_typeof(section_item->'button_href') = 'string' THEN
        href := section_item->>'button_href';
        IF lower(left(href, 8)) = 'https://' THEN
          IF NOT public.cms_external_https_url_is_valid(href) THEN
            RAISE EXCEPTION 'Homepage tile destinations must be safe HTTPS URLs';
          END IF;
          validation_document := jsonb_set(
            validation_document,
            ARRAY['sections', (item_index - 1)::text, 'button_href'],
            to_jsonb('/'),
            false
          );
        ELSIF href ~ '^/product/' THEN
          product_slug := substring(href FROM '^/product/([a-z0-9]+(-[a-z0-9]+)*)$');
          IF product_slug IS NULL OR NOT EXISTS (
            SELECT 1 FROM public.products
            WHERE slug = product_slug AND is_active
          ) THEN
            RAISE EXCEPTION 'Homepage tile destination is not an active product';
          END IF;
        END IF;
      END IF;
    END LOOP;
  END IF;

  IF jsonb_typeof(validation_document->'footer_settings') = 'object'
     AND jsonb_typeof(validation_document->'footer_settings'->'columns') = 'array' THEN
    FOR footer_column, column_index IN
      SELECT value, ordinality
      FROM jsonb_array_elements(validation_document->'footer_settings'->'columns')
        WITH ORDINALITY AS column_rows(value, ordinality)
    LOOP
      IF jsonb_typeof(footer_column) = 'object'
         AND jsonb_typeof(footer_column->'links') = 'array' THEN
        FOR footer_link, link_index IN
          SELECT value, ordinality
          FROM jsonb_array_elements(footer_column->'links')
            WITH ORDINALITY AS link_rows(value, ordinality)
        LOOP
          IF jsonb_typeof(footer_link) = 'object'
             AND jsonb_typeof(footer_link->'href') = 'string' THEN
            href := footer_link->>'href';
            IF lower(left(href, 8)) = 'https://' THEN
              IF NOT public.cms_external_https_url_is_valid(href) THEN
                RAISE EXCEPTION 'Footer destinations must be safe HTTPS URLs';
              END IF;
              validation_document := jsonb_set(
                validation_document,
                ARRAY[
                  'footer_settings', 'columns', (column_index - 1)::text,
                  'links', (link_index - 1)::text, 'href'
                ],
                to_jsonb('/'),
                false
              );
            ELSIF href ~ '^/product/' THEN
              product_slug := substring(href FROM '^/product/([a-z0-9]+(-[a-z0-9]+)*)$');
              IF product_slug IS NULL OR NOT EXISTS (
                SELECT 1 FROM public.products
                WHERE slug = product_slug AND is_active
              ) THEN
                RAISE EXCEPTION 'Footer destination is not an active product';
              END IF;
              validation_document := jsonb_set(
                validation_document,
                ARRAY[
                  'footer_settings', 'columns', (column_index - 1)::text,
                  'links', (link_index - 1)::text, 'href'
                ],
                to_jsonb('/'),
                false
              );
            END IF;
          END IF;
        END LOOP;
      END IF;
    END LOOP;
  END IF;

  PERFORM public.cms_validate_document_with_internal_link_support(
    validation_document,
    p_for_publish
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.cms_validate_document(jsonb, boolean)
  FROM PUBLIC, anon, authenticated;

COMMIT;
