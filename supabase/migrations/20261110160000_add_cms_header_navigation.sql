BEGIN;

ALTER FUNCTION public.cms_validate_document(jsonb, boolean)
  RENAME TO cms_validate_document_base;

CREATE FUNCTION public.cms_validate_document(
  p_document jsonb,
  p_for_publish boolean DEFAULT false
)
RETURNS void
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $function$
DECLARE
  navigation jsonb;
  navigation_item jsonb;
  navigation_key text;
  navigation_label text;
  navigation_href text;
  navigation_order text;
  seen_keys text[] := ARRAY[]::text[];
  allowed_key text;
  item_index integer := 0;
  item_count integer;
BEGIN
  IF jsonb_typeof(p_document) = 'object'
     AND p_document ? 'header_navigation' THEN
    navigation := p_document->'header_navigation';

    IF jsonb_typeof(navigation) IS DISTINCT FROM 'object' THEN
      RAISE EXCEPTION 'Header navigation must be an object containing an items array';
    END IF;
    SELECT count(*) INTO item_count FROM jsonb_object_keys(navigation);
    IF item_count <> 1
       OR NOT (navigation ? 'items')
       OR jsonb_typeof(navigation->'items') IS DISTINCT FROM 'array' THEN
      RAISE EXCEPTION 'Header navigation must contain only an items array';
    END IF;
    IF jsonb_array_length(navigation->'items') > 12 THEN
      RAISE EXCEPTION 'Header navigation may contain at most 12 items';
    END IF;

    FOR navigation_item IN
      SELECT value FROM jsonb_array_elements(navigation->'items')
    LOOP
      IF jsonb_typeof(navigation_item) IS DISTINCT FROM 'object' THEN
        RAISE EXCEPTION 'Every header navigation item must be an object';
      END IF;

      SELECT count(*) INTO item_count
      FROM jsonb_object_keys(navigation_item);
      IF item_count <> 5 THEN
        RAISE EXCEPTION 'Header navigation items contain unsupported or missing fields';
      END IF;
      FOR allowed_key IN SELECT jsonb_object_keys(navigation_item)
      LOOP
        IF allowed_key NOT IN ('key', 'label', 'href', 'visible', 'order') THEN
          RAISE EXCEPTION 'Unsupported header navigation field: %', allowed_key;
        END IF;
      END LOOP;

      navigation_key := navigation_item->>'key';
      navigation_label := navigation_item->>'label';
      navigation_href := navigation_item->>'href';
      navigation_order := navigation_item->>'order';

      IF jsonb_typeof(navigation_item->'key') IS DISTINCT FROM 'string'
         OR navigation_key IS NULL
         OR char_length(navigation_key) > 100
         OR navigation_key !~ '^[a-z0-9]+(-[a-z0-9]+)*$'
         OR navigation_key = ANY(seen_keys) THEN
        RAISE EXCEPTION 'Header navigation keys must be unique lowercase slugs';
      END IF;
      seen_keys := array_append(seen_keys, navigation_key);

      IF jsonb_typeof(navigation_item->'label') IS DISTINCT FROM 'string'
         OR navigation_label IS NULL
         OR char_length(navigation_label) < 1
         OR char_length(navigation_label) > 40
         OR navigation_label <> btrim(navigation_label)
         OR navigation_label ~ '[[:cntrl:]]' THEN
        RAISE EXCEPTION 'Header navigation labels must be 1 to 40 printable characters';
      END IF;

      IF jsonb_typeof(navigation_item->'href') IS DISTINCT FROM 'string'
         OR navigation_href IS NULL
         OR char_length(navigation_href) > 2048
         OR left(navigation_href, 1) <> '/'
         OR left(navigation_href, 2) = '//'
         OR navigation_href ~ '[[:cntrl:]]'
         OR position(':' IN navigation_href) > 0
         OR position(E'\\' IN navigation_href) > 0
         OR (
           navigation_href NOT IN (
             '/', '/products', '/products?sort=price_asc',
             '/products?sort=price_desc', '/products?sort=name',
             '/cart', '/account', '/login'
           )
           AND navigation_href !~
             '^/products[?]category=[a-z0-9]+(-[a-z0-9]+)*$'
         ) THEN
        RAISE EXCEPTION 'Header navigation destinations must be supported safe internal routes';
      END IF;

      IF jsonb_typeof(navigation_item->'visible') IS DISTINCT FROM 'boolean' THEN
        RAISE EXCEPTION 'Header navigation items require a boolean visible flag';
      END IF;
      IF jsonb_typeof(navigation_item->'order') IS DISTINCT FROM 'number'
         OR navigation_order IS NULL
         OR navigation_order !~ '^(0|[1-9][0-9]?)$'
         OR navigation_order::integer <> item_index THEN
        RAISE EXCEPTION 'Header navigation order must be sequential starting at zero';
      END IF;
      item_index := item_index + 1;
    END LOOP;
  END IF;

  PERFORM public.cms_validate_document_base(
    p_document - 'header_navigation',
    p_for_publish
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.cms_validate_document(jsonb, boolean)
  FROM PUBLIC, anon, authenticated;

COMMIT;
