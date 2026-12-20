BEGIN;

ALTER FUNCTION public.cms_validate_document(jsonb, boolean)
  RENAME TO cms_validate_document_with_legacy_footer_settings;

CREATE FUNCTION public.cms_footer_url_authority_is_valid(p_authority text)
RETURNS boolean
LANGUAGE plpgsql
IMMUTABLE
SET search_path = pg_catalog
AS $function$
DECLARE
  authority text := lower(p_authority);
  host text;
  ipv4_part text;
  ipv4_digits text;
  ipv4_last_part text;
  ipv4_parts text[];
  ipv4_count integer;
  ipv4_index integer;
  ipv4_digit_index integer;
  ipv4_radix integer;
  ipv4_digit_value integer;
  ipv4_number numeric;
  ipv4_limit numeric;
  host_bytes bytea := ''::bytea;
  host_decoded text;
  host_character text;
  host_position integer := 1;
  ipv6_address inet;
BEGIN
  IF authority IS NULL OR authority = '' THEN
    RETURN false;
  END IF;
  authority := ltrim(authority, chr(92));
  authority := split_part(authority, chr(92), 1);
  IF authority = ''
     OR strpos(authority, '%') > 0
     OR authority ~ '[<>^|]'
     OR authority ~ '%([^0-9a-f]|$)|%[0-9a-f]([^0-9a-f]|$)'
     OR authority ~ '%([01][0-9a-f]|20|23|2f|3a|3c|3e|3f|40|5b|5c|5d|5e|7c|7f)' THEN
    RETURN false;
  END IF;

  IF left(authority, 2) = ':@' THEN
    authority := substr(authority, 3);
  ELSIF left(authority, 1) = '@' THEN
    authority := substr(authority, 2);
  END IF;

  IF left(authority, 1) = '[' THEN
    BEGIN
      ipv6_address := split_part(substr(authority, 2), ']', 1)::inet;
    EXCEPTION WHEN invalid_text_representation THEN
      RETURN false;
    END;
    RETURN family(ipv6_address) = 6;
  END IF;
  IF strpos(authority, '[') > 0 OR strpos(authority, ']') > 0 THEN
    RETURN false;
  END IF;

  host := split_part(authority, ':', 1);
  WHILE host_position <= length(host)
  LOOP
    IF substr(host, host_position, 1) = '%' THEN
      host_bytes := host_bytes || decode(substr(host, host_position + 1, 2), 'hex');
      host_position := host_position + 3;
    ELSE
      host_character := substr(host, host_position, 1);
      host_bytes := host_bytes || convert_to(host_character, 'UTF8');
      host_position := host_position + 1;
    END IF;
  END LOOP;
  BEGIN
    host_decoded := convert_from(host_bytes, 'UTF8');
  EXCEPTION WHEN character_not_in_repertoire THEN
    RETURN false;
  END;
  IF strpos(host_decoded, chr(1564)) > 0
     OR strpos(host_decoded, chr(8204)) > 0
     OR strpos(host_decoded, chr(8205)) > 0
     OR strpos(host_decoded, chr(8206)) > 0
     OR strpos(host_decoded, chr(8207)) > 0
     OR strpos(host_decoded, chr(8234)) > 0
     OR strpos(host_decoded, chr(8235)) > 0
     OR strpos(host_decoded, chr(8236)) > 0
     OR strpos(host_decoded, chr(8237)) > 0
     OR strpos(host_decoded, chr(8238)) > 0
     OR strpos(host_decoded, chr(8294)) > 0
     OR strpos(host_decoded, chr(8295)) > 0
     OR strpos(host_decoded, chr(8296)) > 0
     OR strpos(host_decoded, chr(8297)) > 0 THEN
    RETURN false;
  END IF;

  IF right(host, 1) = '.' THEN
    host := left(host, length(host) - 1);
  END IF;
  IF host <> '' AND right(host, 1) <> '.' THEN
    ipv4_parts := string_to_array(host, '.');
    ipv4_count := cardinality(ipv4_parts);
    ipv4_last_part := ipv4_parts[ipv4_count];
    IF ipv4_last_part ~ '^[0-9]+$'
       OR ipv4_last_part ~ '^0[x][0-9a-f]+$' THEN
      IF ipv4_count > 4 THEN
        RETURN false;
      END IF;

      CASE ipv4_count
        WHEN 1 THEN ipv4_limit := 4294967295;
        WHEN 2 THEN ipv4_limit := 16777215;
        WHEN 3 THEN ipv4_limit := 65535;
        ELSE ipv4_limit := 255;
      END CASE;

      ipv4_index := 0;
      FOREACH ipv4_part IN ARRAY ipv4_parts
      LOOP
        ipv4_index := ipv4_index + 1;
        IF ipv4_part = '' THEN
          RETURN false;
        ELSIF ipv4_part ~ '^0[x][0-9a-f]+$' THEN
          ipv4_radix := 16;
          ipv4_digits := substr(ipv4_part, 3);
        ELSIF ipv4_part ~ '^0[0-9]+$' THEN
          ipv4_radix := 8;
          ipv4_digits := substr(ipv4_part, 2);
          IF ipv4_digits ~ '[89]' THEN
            RETURN false;
          END IF;
        ELSIF ipv4_part ~ '^[0-9]+$' THEN
          ipv4_radix := 10;
          ipv4_digits := ipv4_part;
        ELSE
          RETURN false;
        END IF;

        ipv4_number := 0;
        FOR ipv4_digit_index IN 1..length(ipv4_digits)
        LOOP
          ipv4_digit_value := strpos(
            CASE ipv4_radix
              WHEN 8 THEN '01234567'
              WHEN 10 THEN '0123456789'
              ELSE '0123456789abcdef'
            END,
            substr(ipv4_digits, ipv4_digit_index, 1)
          ) - 1;
          IF ipv4_digit_value < 0 THEN
            RETURN false;
          END IF;
          ipv4_number := ipv4_number * ipv4_radix + ipv4_digit_value;
        END LOOP;

        IF (ipv4_index < ipv4_count AND ipv4_number > 255)
           OR (ipv4_index = ipv4_count AND ipv4_number > ipv4_limit) THEN
          RETURN false;
        END IF;
      END LOOP;
    END IF;
  END IF;

  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.cms_footer_url_authority_is_valid(text)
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
  footer_settings jsonb;
  footer_column jsonb;
  footer_link jsonb;
  social_item jsonb;
  legacy_document jsonb;
  legacy_footer jsonb;
  legacy_columns jsonb := '[]'::jsonb;
  legacy_links jsonb;
  allowed_footer_fields text[] := ARRAY[
    'visible', 'brand_name', 'brand_description', 'brand_logo_url',
    'brand_visible', 'columns', 'contact_email', 'contact_phone',
    'social_visible', 'social_links', 'copyright', 'payment_text',
    'background_color', 'text_color', 'heading_color', 'link_color',
    'link_hover_color', 'brand_name_color', 'brand_description_color',
    'social_icon_color', 'divider_color', 'font_size', 'font_weight',
    'column_spacing', 'padding_top', 'padding_bottom', 'border_radius',
    'desktop_columns', 'tablet_columns', 'mobile_columns',
    'desktop_alignment', 'tablet_alignment', 'mobile_alignment'
  ];
  allowed_link_routes text[] := ARRAY[
    '/', '/products', '/products?featured=true', '/products?offers=true',
    '/products?sort=price_asc', '/products?sort=price_desc',
    '/products?sort=name', '/cart', '/account', '/login', '/about',
    '/contact', '/faqs', '/shipping-information', '/returns-refunds',
    '/privacy-policy', '/terms-conditions'
  ];
  allowed_networks text[] := ARRAY[
    'facebook', 'instagram', 'twitter', 'youtube',
    'pinterest', 'linkedin', 'tiktok', 'other'
  ];
  safe_https_url_pattern text :=
    '^https://(:?@)?([^/@:?#[:space:]]+|\[[0-9A-Fa-f:.]+\])(:|:0*([0-9]{1,4}|[1-5][0-9]{4}|6[0-4][0-9]{3}|65[0-4][0-9]{2}|655[0-2][0-9]|6553[0-5]))?([/?#][^[:cntrl:]]*|\\[^[:cntrl:]]*)?$';
  -- URL policy is mirrored by PRINTABLE_ASCII_URL_PATTERN in homepage-document.ts.
  printable_ascii_url_pattern text := '^[!-~]+$';
  malformed_percent_escape_pattern text :=
    '%([^0-9A-Fa-f]|$)|%[0-9A-Fa-f]([^0-9A-Fa-f]|$)';
  field_name text;
  route_value text;
  network_name text;
  seen_networks text[] := ARRAY[]::text[];
  published_slugs text[] := ARRAY[]::text[];
  item_count integer;
  item_number numeric;
BEGIN
  IF p_document ? 'footer_settings' THEN
    footer_settings := p_document->'footer_settings';
    IF jsonb_typeof(footer_settings) IS DISTINCT FROM 'object' THEN
      RAISE EXCEPTION 'Footer settings must be an object';
    END IF;

    FOR field_name IN SELECT jsonb_object_keys(footer_settings)
    LOOP
      IF NOT (field_name = ANY(allowed_footer_fields)) THEN
        RAISE EXCEPTION 'Unsupported footer setting: %', field_name;
      END IF;
    END LOOP;

    IF footer_settings ? 'visible'
       AND footer_settings->'visible' <> 'null'::jsonb
       AND jsonb_typeof(footer_settings->'visible') IS DISTINCT FROM 'boolean' THEN
      RAISE EXCEPTION 'Footer visibility must be boolean';
    END IF;
    IF footer_settings ? 'brand_name'
       AND footer_settings->'brand_name' <> 'null'::jsonb
       AND (jsonb_typeof(footer_settings->'brand_name') IS DISTINCT FROM 'string'
            OR char_length(footer_settings->>'brand_name') < 1
            OR char_length(footer_settings->>'brand_name') > 120) THEN
      RAISE EXCEPTION 'Footer brand name is invalid';
    END IF;
    IF footer_settings ? 'brand_logo_url'
       AND footer_settings->'brand_logo_url' <> 'null'::jsonb
       AND (jsonb_typeof(footer_settings->'brand_logo_url') IS DISTINCT FROM 'string'
            OR char_length(footer_settings->>'brand_logo_url') > 2048
            OR (footer_settings->>'brand_logo_url') <> ''
               AND (
                 strpos(footer_settings->>'brand_logo_url', ' ') > 0
                 OR footer_settings->>'brand_logo_url' ~ '[[:cntrl:]]'
                 OR (footer_settings->>'brand_logo_url' COLLATE "C")
                    !~ printable_ascii_url_pattern
                 OR footer_settings->>'brand_logo_url' ~ malformed_percent_escape_pattern
                 OR footer_settings->>'brand_logo_url' !~* safe_https_url_pattern
                 OR NOT public.cms_footer_url_authority_is_valid(
                   substring(lower(footer_settings->>'brand_logo_url') FROM '^https://([^/?#]*)')
                 )
               )) THEN
      RAISE EXCEPTION 'Footer brand logo must use a safe HTTPS URL';
    END IF;
    FOREACH field_name IN ARRAY ARRAY['brand_visible', 'social_visible']
    LOOP
      IF footer_settings ? field_name
         AND footer_settings->field_name <> 'null'::jsonb
         AND jsonb_typeof(footer_settings->field_name) IS DISTINCT FROM 'boolean' THEN
        RAISE EXCEPTION 'Footer visibility settings must be boolean';
      END IF;
    END LOOP;

    FOREACH field_name IN ARRAY ARRAY[
      'heading_color', 'link_color', 'link_hover_color', 'brand_name_color',
      'brand_description_color', 'social_icon_color', 'divider_color'
    ]
    LOOP
      IF footer_settings ? field_name
         AND footer_settings->field_name <> 'null'::jsonb
         AND (jsonb_typeof(footer_settings->field_name) IS DISTINCT FROM 'string'
              OR footer_settings->>field_name !~ '^#[0-9A-Fa-f]{6}$') THEN
        RAISE EXCEPTION 'Footer colors must be six-digit hexadecimal colors';
      END IF;
    END LOOP;

    IF jsonb_typeof(footer_settings->'font_size') IS NOT NULL THEN
      IF footer_settings->'font_size' <> 'null'::jsonb
         AND jsonb_typeof(footer_settings->'font_size') IS DISTINCT FROM 'number' THEN
        RAISE EXCEPTION 'Footer font size is invalid';
      END IF;
      IF footer_settings->'font_size' <> 'null'::jsonb THEN
        item_number := (footer_settings->>'font_size')::numeric;
        IF item_number NOT IN (12, 14, 16, 18, 20, 22, 24) THEN
          RAISE EXCEPTION 'Footer font size is invalid';
        END IF;
      END IF;
    END IF;
    IF jsonb_typeof(footer_settings->'font_weight') IS NOT NULL THEN
      IF footer_settings->'font_weight' <> 'null'::jsonb
         AND jsonb_typeof(footer_settings->'font_weight') IS DISTINCT FROM 'number' THEN
        RAISE EXCEPTION 'Footer font weight is invalid';
      END IF;
      IF footer_settings->'font_weight' <> 'null'::jsonb THEN
        item_number := (footer_settings->>'font_weight')::numeric;
        IF item_number NOT IN (400, 500, 600, 700) THEN
          RAISE EXCEPTION 'Footer font weight is invalid';
        END IF;
      END IF;
    END IF;

    FOREACH field_name IN ARRAY ARRAY[
      'column_spacing', 'padding_top', 'padding_bottom', 'border_radius',
      'desktop_columns', 'tablet_columns', 'mobile_columns'
    ]
    LOOP
      IF footer_settings ? field_name
         AND footer_settings->field_name <> 'null'::jsonb THEN
        IF jsonb_typeof(footer_settings->field_name) IS DISTINCT FROM 'number' THEN
          RAISE EXCEPTION 'Footer layout setting is invalid';
        END IF;
        item_number := (footer_settings->>field_name)::numeric;
        IF (field_name = 'column_spacing' AND item_number NOT IN (8, 12, 16, 20, 24, 32, 40, 48, 56, 64))
           OR (field_name IN ('padding_top', 'padding_bottom')
               AND item_number NOT IN (16, 24, 32, 40, 48, 56, 64, 72, 80, 88, 96))
           OR (field_name = 'border_radius' AND item_number NOT IN (0, 4, 8, 12, 16, 20, 24))
           OR (field_name IN ('desktop_columns', 'tablet_columns', 'mobile_columns')
               AND item_number NOT IN (1, 2, 3, 4, 5)) THEN
          RAISE EXCEPTION 'Footer layout setting is invalid';
        END IF;
      END IF;
    END LOOP;
    FOREACH field_name IN ARRAY ARRAY[
      'desktop_alignment', 'tablet_alignment', 'mobile_alignment'
    ]
    LOOP
      IF footer_settings ? field_name
         AND footer_settings->field_name <> 'null'::jsonb
         AND (jsonb_typeof(footer_settings->field_name) IS DISTINCT FROM 'string'
              OR footer_settings->>field_name NOT IN ('left', 'center')) THEN
        RAISE EXCEPTION 'Footer alignment is invalid';
      END IF;
    END LOOP;

    IF jsonb_typeof(footer_settings->'columns') IS DISTINCT FROM 'array' THEN
      RAISE EXCEPTION 'Footer may contain at most four columns';
    END IF;
    IF jsonb_array_length(footer_settings->'columns') > 4 THEN
      RAISE EXCEPTION 'Footer may contain at most four columns';
    END IF;
    IF jsonb_typeof(p_document->'pages') = 'array' THEN
      SELECT coalesce(array_agg(page->>'slug'), ARRAY[]::text[])
      INTO published_slugs
      FROM jsonb_array_elements(p_document->'pages') AS pages(page)
      WHERE page->'is_published' = 'true'::jsonb
        AND char_length(btrim(page->>'body')) > 0;
    END IF;

    FOR footer_column IN
      SELECT value FROM jsonb_array_elements(footer_settings->'columns')
    LOOP
      IF jsonb_typeof(footer_column) IS DISTINCT FROM 'object' THEN
        RAISE EXCEPTION 'Footer columns must be objects';
      END IF;
      IF (SELECT count(*) FROM jsonb_object_keys(footer_column)) NOT IN (2, 3)
         OR EXISTS (
           SELECT 1 FROM jsonb_object_keys(footer_column) AS keys(name)
           WHERE name NOT IN ('title', 'links', 'visible')
         )
         OR jsonb_typeof(footer_column->'title') IS DISTINCT FROM 'string'
         OR char_length(footer_column->>'title') > 60
         OR (footer_column ? 'visible'
             AND jsonb_typeof(footer_column->'visible') IS DISTINCT FROM 'boolean')
      THEN
        RAISE EXCEPTION 'Footer column is invalid';
      END IF;
      IF jsonb_typeof(footer_column->'links') IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION 'Footer column links must be an array';
      END IF;
      IF jsonb_array_length(footer_column->'links') > 8 THEN
        RAISE EXCEPTION 'Footer column is invalid';
      END IF;

      legacy_links := '[]'::jsonb;
      FOR footer_link IN SELECT value FROM jsonb_array_elements(footer_column->'links')
      LOOP
        IF jsonb_typeof(footer_link) IS DISTINCT FROM 'object' THEN
          RAISE EXCEPTION 'Footer links must be objects';
        END IF;
        IF (SELECT count(*) FROM jsonb_object_keys(footer_link)) NOT IN (2, 3)
           OR EXISTS (
             SELECT 1 FROM jsonb_object_keys(footer_link) AS keys(name)
             WHERE name NOT IN ('label', 'href', 'visible')
           )
           OR jsonb_typeof(footer_link->'label') IS DISTINCT FROM 'string'
           OR char_length(footer_link->>'label') < 1
           OR char_length(footer_link->>'label') > 60
           OR jsonb_typeof(footer_link->'href') IS DISTINCT FROM 'string'
           OR char_length(footer_link->>'href') > 2048
           OR (footer_link ? 'visible'
               AND jsonb_typeof(footer_link->'visible') IS DISTINCT FROM 'boolean') THEN
          RAISE EXCEPTION 'Footer link is invalid';
        END IF;

        route_value := footer_link->>'href';
        IF left(route_value, 1) <> '/'
           OR left(route_value, 2) = '//'
           OR route_value ~ '[[:cntrl:]]'
           OR position(':' IN route_value) > 0
           OR position(E'\\' IN route_value) > 0
           OR (NOT (route_value = ANY(allowed_link_routes))
               AND route_value !~ '^/products[?]category=[a-z0-9]+(-[a-z0-9]+)*$') THEN
          RAISE EXCEPTION 'Footer destination is not a supported storefront route';
        END IF;
        IF coalesce(
             nullif(footer_settings->'visible', 'null'::jsonb),
             'true'::jsonb
           ) = 'true'::jsonb
           AND coalesce(footer_column->'visible', 'true'::jsonb) = 'true'::jsonb
           AND coalesce(footer_link->'visible', 'true'::jsonb) = 'true'::jsonb
           AND route_value IN (
             '/about', '/contact', '/faqs', '/shipping-information',
             '/returns-refunds', '/privacy-policy', '/terms-conditions'
           )
           AND NOT (substring(route_value FROM 2) = ANY(published_slugs)) THEN
          RAISE EXCEPTION 'Visible footer links may only target published information pages';
        END IF;

        IF coalesce(
             nullif(footer_settings->'visible', 'null'::jsonb),
             'true'::jsonb
           ) = 'true'::jsonb
           AND coalesce(footer_column->'visible', 'true'::jsonb) = 'true'::jsonb
           AND coalesce(footer_link->'visible', 'true'::jsonb) = 'true'::jsonb THEN
          legacy_links := legacy_links || jsonb_build_array(
             jsonb_build_object(
               'label', footer_link->'label',
               'href', CASE
                 WHEN route_value IN ('/products?featured=true', '/products?offers=true')
                   THEN '/products'
                 ELSE route_value
               END
             )
          );
        END IF;
      END LOOP;
      legacy_columns := legacy_columns || jsonb_build_array(
        jsonb_build_object('title', footer_column->'title', 'links', legacy_links)
      );
    END LOOP;

    IF jsonb_typeof(footer_settings->'social_links') IS DISTINCT FROM 'array' THEN
      RAISE EXCEPTION 'Footer may contain at most eight social links';
    END IF;
    IF jsonb_array_length(footer_settings->'social_links') > 8 THEN
      RAISE EXCEPTION 'Footer may contain at most eight social links';
    END IF;
    FOR social_item IN
      SELECT value FROM jsonb_array_elements(footer_settings->'social_links')
    LOOP
      IF jsonb_typeof(social_item) IS DISTINCT FROM 'object' THEN
        RAISE EXCEPTION 'Social link entries must be objects';
      END IF;
      IF (SELECT count(*) FROM jsonb_object_keys(social_item)) NOT IN (2, 3, 4)
         OR EXISTS (
           SELECT 1 FROM jsonb_object_keys(social_item) AS keys(name)
           WHERE name NOT IN ('network', 'label', 'url', 'visible')
         )
         OR jsonb_typeof(social_item->'network') IS DISTINCT FROM 'string'
         OR NOT (social_item->>'network' = ANY(allowed_networks))
         OR jsonb_typeof(social_item->'url') IS DISTINCT FROM 'string'
         OR char_length(social_item->>'url') > 2048
         OR (social_item ? 'label'
             AND (jsonb_typeof(social_item->'label') IS DISTINCT FROM 'string'
                  OR char_length(social_item->>'label') < 1
                  OR char_length(social_item->>'label') > 40))
         OR (social_item ? 'visible'
             AND jsonb_typeof(social_item->'visible') IS DISTINCT FROM 'boolean')
         OR strpos(social_item->>'url', ' ') > 0
         OR social_item->>'url' ~ '[[:cntrl:]]'
         OR (social_item->>'url' COLLATE "C") !~ printable_ascii_url_pattern
         OR social_item->>'url' ~ malformed_percent_escape_pattern
         OR social_item->>'url' !~* safe_https_url_pattern
         OR NOT public.cms_footer_url_authority_is_valid(
           substring(lower(social_item->>'url') FROM '^https://([^/?#]*)')
         ) THEN
        RAISE EXCEPTION 'Footer social links must use safe HTTPS URLs';
      END IF;
      network_name := social_item->>'network';
      IF network_name = ANY(seen_networks) THEN
        RAISE EXCEPTION 'Footer social networks may only be configured once';
      END IF;
      seen_networks := array_append(seen_networks, network_name);
    END LOOP;

    legacy_footer := footer_settings - ARRAY[
      'visible', 'brand_name', 'brand_logo_url', 'brand_visible',
      'social_visible', 'heading_color', 'link_color', 'link_hover_color',
      'brand_name_color', 'brand_description_color', 'social_icon_color',
      'divider_color', 'font_size', 'font_weight', 'column_spacing',
      'padding_top', 'padding_bottom', 'border_radius', 'desktop_columns',
      'tablet_columns', 'mobile_columns', 'desktop_alignment',
      'tablet_alignment', 'mobile_alignment'
    ];
    legacy_footer := jsonb_set(legacy_footer, '{columns}', legacy_columns, false);
    legacy_footer := jsonb_set(legacy_footer, '{social_links}', '[]'::jsonb, false);
    legacy_document := jsonb_set(p_document, '{footer_settings}', legacy_footer, false);
  ELSE
    legacy_document := p_document;
  END IF;

  PERFORM public.cms_validate_document_with_legacy_footer_settings(
    legacy_document,
    p_for_publish
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.cms_validate_document(jsonb, boolean)
  FROM PUBLIC, anon, authenticated;

COMMIT;
